import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Columns3, Copy, Database, FileJson, GitBranch, Search, Table2, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SectionHeader } from '@/components/ui/section-header'
import { StatCard } from '@/components/ui/stat-card'
import {
  askDatabaseExplorer,
  buildDatabaseExplorerSelect,
  deleteDatabaseExplorerSchema,
  getDatabaseExplorerExample,
  getDatabaseExplorerTable,
  importDatabaseExplorerSchema,
  searchDatabaseExplorerSchema,
  useDatabaseExplorerSchemaQuery,
  useDatabaseExplorerSchemasQuery,
  type DatabaseExplorerColumn,
  type DatabaseExplorerTable,
  type RuleBasedAnswer,
  type SchemaSearchResult,
  type TableDetails,
} from '@/services/database-explorer-api'

const emptySearch: SchemaSearchResult = { tables: [], columns: [] }

function textareaClass(extra = '') {
  return `min-h-28 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40 ${extra}`
}

function selectClass(extra = '') {
  return `h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40 ${extra}`
}

function formatQualifiedName(table: DatabaseExplorerTable | { name: string; schemaName?: string }) {
  return table.schemaName ? `${table.schemaName}.${table.name}` : table.name
}

function columnLabel(column: DatabaseExplorerColumn) {
  const flags = [column.primaryKey ? 'PK' : '', column.foreignKey ? 'FK' : ''].filter(Boolean)
  return `${column.name} (${column.dataType}${flags.length ? `, ${flags.join('/')}` : ''})`
}

export function DatabaseExplorerPage() {
  const { schemaId } = useParams()
  return schemaId ? <DatabaseExplorerDetails schemaId={schemaId} /> : <DatabaseExplorerHome />
}

function DatabaseExplorerHome() {
  const navigate = useNavigate()
  const schemasQuery = useDatabaseExplorerSchemasQuery()
  const schemas = schemasQuery.data ?? []
  const [showImport, setShowImport] = useState(false)
  const [importName, setImportName] = useState('')
  const [databaseType, setDatabaseType] = useState('sqlserver')
  const [jsonText, setJsonText] = useState('')
  const [message, setMessage] = useState('')
  const [importing, setImporting] = useState(false)
  const [filter, setFilter] = useState('')

  const filteredSchemas = useMemo(() => {
    const query = filter.trim().toLowerCase()
    if (!query) return schemas
    return schemas.filter((schema) => `${schema.name} ${schema.description} ${schema.databaseType}`.toLowerCase().includes(query))
  }, [filter, schemas])

  async function loadExample() {
    try {
      const example = await getDatabaseExplorerExample()
      setImportName(String(example.name || 'Banco Portal Educacao'))
      setDatabaseType(String(example.databaseType || 'sqlserver'))
      setJsonText(JSON.stringify(example, null, 2))
      setShowImport(true)
      setMessage('Exemplo carregado para importacao.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel carregar o exemplo.')
    }
  }

  async function importSchema() {
    if (!jsonText.trim()) {
      setMessage('Cole um JSON de schema antes de importar.')
      return
    }
    try {
      setImporting(true)
      const parsed = JSON.parse(jsonText)
      const result = await importDatabaseExplorerSchema({
        ...parsed,
        name: importName.trim() || parsed.name,
        databaseType,
      })
      await schemasQuery.refetch()
      setMessage(`Importado: ${result.summary.tables} tabelas, ${result.summary.columns} colunas e ${result.summary.relationships} relacionamentos.`)
      navigate(`/database-explorer/${result.schema.id}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'JSON invalido ou falha na importacao.')
    } finally {
      setImporting(false)
    }
  }

  async function removeSchema(id: number) {
    try {
      await deleteDatabaseExplorerSchema(id)
      await schemasQuery.refetch()
      setMessage('Schema removido com os metadados relacionados.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel remover o schema.')
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Dados"
        title="Database Explorer"
        description="Importe schemas, pesquise tabelas e colunas, visualize relacionamentos e gere SELECTs basicos por regras internas."
        action={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => void loadExample()}>
              <FileJson className="mr-2 h-4 w-4" />
              Carregar exemplo
            </Button>
            <Button type="button" onClick={() => setShowImport((current) => !current)}>
              <FileJson className="mr-2 h-4 w-4" />
              Importar schema
            </Button>
          </div>
        }
      />

      <div className="rounded-2xl border border-accent/25 bg-accent/10 p-4 text-sm text-foreground">
        Este modulo nao usa IA. As respostas sao geradas por busca, relacionamentos e regras internas com base no schema importado. As consultas geradas sao sugestoes para apoio ao QA, revise antes de executar em qualquer ambiente. Nesta versao, apenas SELECT e gerado.
      </div>

      {message ? <div className="rounded-2xl border border-border bg-white/[0.03] p-4 text-sm text-muted">{message}</div> : null}

      {showImport ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Importacao JSON</p>
              <h2 className="font-display text-xl font-bold text-foreground">Estrutura do banco</h2>
            </div>
            <Badge tone="info">Metadados apenas</Badge>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Input value={importName} onChange={(event) => setImportName(event.target.value)} placeholder="Nome do schema" />
            <select value={databaseType} onChange={(event) => setDatabaseType(event.target.value)} className={selectClass()}>
              <option value="sqlserver">SQL Server</option>
              <option value="mysql">MySQL</option>
              <option value="postgres">Postgres</option>
              <option value="generic">Generico</option>
            </select>
          </div>
          <textarea
            value={jsonText}
            onChange={(event) => setJsonText(event.target.value)}
            className={textareaClass('min-h-80 font-mono')}
            placeholder='{"name":"Banco Portal Educacao","databaseType":"sqlserver","tables":[...],"relationships":[...]}'
          />
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={() => void importSchema()} disabled={importing}>
              <Database className="mr-2 h-4 w-4" />
              {importing ? 'Importando...' : 'Importar'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void loadExample()}>
              Usar JSON exemplo
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={Database} label="Schemas" value={String(schemas.length)} helper="estruturas importadas" />
        <StatCard icon={Table2} label="Tabelas" value={String(schemas.reduce((total, schema) => total + schema.totalTables, 0))} helper="metadados catalogados" />
        <StatCard icon={GitBranch} label="Relacionamentos" value={String(schemas.reduce((total, schema) => total + schema.totalRelationships, 0))} helper="FKs mapeadas" />
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Schemas cadastrados</p>
            <h2 className="font-display text-xl font-bold text-foreground">Explorar estruturas</h2>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-muted" />
            <Input className="pl-10" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Buscar schema" />
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          {filteredSchemas.map((schema) => (
            <div key={schema.id} className="rounded-2xl border border-border bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <Link to={`/database-explorer/${schema.id}`} className="min-w-0">
                  <p className="font-semibold text-foreground">{schema.name}</p>
                  <p className="mt-1 text-sm text-muted">{schema.description || 'Sem descricao.'}</p>
                </Link>
                <Badge tone="neutral">{schema.databaseType}</Badge>
              </div>
              <div className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-3">
                <span>{schema.totalTables} tabelas</span>
                <span>{schema.totalColumns} colunas</span>
                <span>{schema.totalRelationships} relacoes</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to={`/database-explorer/${schema.id}`}>
                  <Button type="button" variant="secondary">Abrir</Button>
                </Link>
                <Button type="button" variant="ghost" onClick={() => void removeSchema(schema.id)}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  Remover
                </Button>
              </div>
            </div>
          ))}
          {!filteredSchemas.length ? (
            <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
              {schemasQuery.isLoading ? 'Carregando schemas...' : 'Nenhum schema importado ainda.'}
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  )
}

function DatabaseExplorerDetails({ schemaId }: { schemaId: string }) {
  const detailsQuery = useDatabaseExplorerSchemaQuery(schemaId)
  const details = detailsQuery.data
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null)
  const [tableDetails, setTableDetails] = useState<TableDetails | null>(null)
  const [searchText, setSearchText] = useState('')
  const [searchResult, setSearchResult] = useState<SchemaSearchResult>(emptySearch)
  const [message, setMessage] = useState('')
  const [selectedColumns, setSelectedColumns] = useState<string[]>([])
  const [filterColumn, setFilterColumn] = useState('')
  const [filterOperator, setFilterOperator] = useState('=')
  const [filterValue, setFilterValue] = useState('')
  const [topRows, setTopRows] = useState('100')
  const [generatedSql, setGeneratedSql] = useState('')
  const [question, setQuestion] = useState('Onde pode estar salvo o status do aluno?')
  const [answer, setAnswer] = useState<RuleBasedAnswer | null>(null)

  const tables = details?.tables ?? []
  const relationships = details?.relationships ?? []

  useEffect(() => {
    if (!selectedTableId && tables.length) {
      setSelectedTableId(tables[0].id)
    }
  }, [selectedTableId, tables])

  useEffect(() => {
    if (!selectedTableId) return
    getDatabaseExplorerTable(selectedTableId)
      .then((nextDetails) => {
        setTableDetails(nextDetails)
        setSelectedColumns(nextDetails.columns.slice(0, 4).map((column) => column.name))
        setFilterColumn(nextDetails.columns.find((column) => /status|situacao/i.test(column.name))?.name || '')
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : 'Nao foi possivel carregar a tabela.'))
  }, [selectedTableId])

  async function runSearch() {
    try {
      setSearchResult(await searchDatabaseExplorerSchema(schemaId, searchText))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel pesquisar.')
    }
  }

  async function generateSelect() {
    if (!selectedTableId) return
    try {
      const result = await buildDatabaseExplorerSelect({
        schemaId: Number(schemaId),
        tableId: selectedTableId,
        columns: selectedColumns,
        filters: filterColumn && filterValue ? [{ column: filterColumn, operator: filterOperator, value: filterValue }] : [],
        top: Number(topRows) || 100,
      })
      setGeneratedSql(result.sql)
      setMessage('SELECT gerado. Revise antes de executar.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel gerar o SELECT.')
    }
  }

  async function analyzeQuestion() {
    try {
      setAnswer(await askDatabaseExplorer(schemaId, question))
      setMessage('Analise por regras concluida.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel analisar a pergunta.')
    }
  }

  function toggleColumn(columnName: string) {
    setSelectedColumns((current) => (
      current.includes(columnName) ? current.filter((name) => name !== columnName) : [...current, columnName]
    ))
  }

  const visibleTables = searchResult.tables.length || searchResult.columns.length ? searchResult.tables : tables

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Database Explorer"
        title={details?.schema.name || 'Schema'}
        description="Navegue por tabelas, colunas e relacionamentos importados. Nenhum SQL e executado: o modulo apenas gera texto para revisao."
        action={
          <Link to="/database-explorer">
            <Button type="button" variant="secondary">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar
            </Button>
          </Link>
        }
      />

      {message ? <div className="rounded-2xl border border-border bg-white/[0.03] p-4 text-sm text-muted">{message}</div> : null}

      {details ? (
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard icon={Table2} label="Tabelas" value={String(details.schema.totalTables)} helper={details.schema.databaseType} />
          <StatCard icon={Columns3} label="Colunas" value={String(details.schema.totalColumns)} helper="campos importados" />
          <StatCard icon={GitBranch} label="Relacionamentos" value={String(details.schema.totalRelationships)} helper="ligacoes diretas" />
        </div>
      ) : null}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Busca</p>
            <h2 className="font-display text-xl font-bold text-foreground">Tabela, coluna ou tipo</h2>
          </div>
          <div className="flex w-full gap-2 lg:w-[520px]">
            <Input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="aluno, status, int..." />
            <Button type="button" variant="secondary" onClick={() => void runSearch()}>
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {searchResult.columns.length ? (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {searchResult.columns.slice(0, 12).map((column) => (
              <button key={column.id} type="button" onClick={() => setSelectedTableId(column.tableId)} className="rounded-2xl border border-border bg-white/[0.02] p-3 text-left text-sm transition hover:border-accent/30">
                <span className="font-semibold text-foreground">{column.tableName}.{column.name}</span>
                <span className="mt-1 block text-muted">{column.dataType}</span>
              </button>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="space-y-6">
        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Tabelas</p>
            <h2 className="font-display text-xl font-bold text-foreground">Estrutura importada</h2>
          </div>
          <div className="max-h-[680px] space-y-2 overflow-auto pr-1">
            {visibleTables.map((table) => (
              <button
                key={table.id}
                type="button"
                onClick={() => setSelectedTableId(table.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${selectedTableId === table.id ? 'border-accent/40 bg-accent/10' : 'border-border bg-white/[0.02] hover:border-accent/30'}`}
              >
                <span className="font-semibold text-foreground">{formatQualifiedName(table)}</span>
                <span className="mt-2 block text-sm text-muted">{table.columnCount} colunas, {table.relationshipCount} relacoes</span>
              </button>
            ))}
            {!visibleTables.length ? <p className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">{detailsQuery.isLoading ? 'Carregando...' : 'Nenhuma tabela encontrada.'}</p> : null}
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Tabela selecionada</p>
                <h2 className="font-display text-xl font-bold text-foreground">{tableDetails ? formatQualifiedName(tableDetails.table) : 'Selecione uma tabela'}</h2>
              </div>
              {tableDetails ? <Badge tone="info">{tableDetails.columns.length} colunas</Badge> : null}
            </div>
            {tableDetails ? (
              <div className="overflow-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      <th className="border-b border-border px-3 py-2">Coluna</th>
                      <th className="border-b border-border px-3 py-2">Tipo</th>
                      <th className="border-b border-border px-3 py-2">Nulo</th>
                      <th className="border-b border-border px-3 py-2">Chaves</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableDetails.columns.map((column) => (
                      <tr key={column.id}>
                        <td className="border-b border-border/60 px-3 py-2 font-semibold text-foreground">{column.name}</td>
                        <td className="border-b border-border/60 px-3 py-2 text-muted">{column.dataType}{column.length ? `(${column.length})` : ''}</td>
                        <td className="border-b border-border/60 px-3 py-2 text-muted">{column.nullable ? 'Sim' : 'Nao'}</td>
                        <td className="border-b border-border/60 px-3 py-2">
                          <div className="flex gap-2">
                            {column.primaryKey ? <Badge tone="warning">PK</Badge> : null}
                            {column.foreignKey ? <Badge tone="info">FK</Badge> : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Relacionamentos</p>
              <h2 className="font-display text-xl font-bold text-foreground">Ligacoes diretas</h2>
            </div>
            <div className="grid gap-2">
              {(tableDetails ? [...tableDetails.outgoingRelationships, ...tableDetails.incomingRelationships] : relationships).slice(0, 12).map((relationship) => (
                <div key={relationship.id} className="rounded-2xl border border-border bg-white/[0.02] p-3 text-sm">
                  <span className="font-semibold text-foreground">{relationship.fromTable}.{relationship.fromColumn}</span>
                  <span className="px-2 text-muted">-&gt;</span>
                  <span className="font-semibold text-foreground">{relationship.toTable}.{relationship.toColumn}</span>
                  {relationship.constraintName ? <span className="mt-1 block text-muted">{relationship.constraintName}</span> : null}
                </div>
              ))}
              {!relationships.length ? <p className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">Nenhum relacionamento importado.</p> : null}
            </div>
          </Card>
        </div>
      </div>

      <div className="space-y-6">
        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Gerador de SELECT</p>
            <h2 className="font-display text-xl font-bold text-foreground">Consulta basica</h2>
          </div>
          {tableDetails ? (
            <>
              <div className="grid gap-2 md:grid-cols-2">
                {tableDetails.columns.map((column) => (
                  <label key={column.id} className="flex items-center gap-3 rounded-2xl border border-border bg-white/[0.02] p-3 text-sm text-foreground">
                    <input type="checkbox" checked={selectedColumns.includes(column.name)} onChange={() => toggleColumn(column.name)} />
                    <span>{columnLabel(column)}</span>
                  </label>
                ))}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <select value={filterColumn} onChange={(event) => setFilterColumn(event.target.value)} className={selectClass()}>
                  <option value="">Sem filtro</option>
                  {tableDetails.columns.map((column) => <option key={column.id} value={column.name}>{column.name}</option>)}
                </select>
                <select value={filterOperator} onChange={(event) => setFilterOperator(event.target.value)} className={selectClass()}>
                  {['=', '<>', '!=', '>', '>=', '<', '<=', 'LIKE'].map((operator) => <option key={operator} value={operator}>{operator}</option>)}
                </select>
                <Input value={filterValue} onChange={(event) => setFilterValue(event.target.value)} placeholder="Valor do filtro" />
                <Input value={topRows} onChange={(event) => setTopRows(event.target.value)} placeholder="TOP" />
              </div>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={() => void generateSelect()}>Gerar SELECT</Button>
                <Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(generatedSql)} disabled={!generatedSql}>
                  <Copy className="mr-2 h-4 w-4" />
                  Copiar SQL
                </Button>
              </div>
              {generatedSql ? <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{generatedSql}</pre> : null}
            </>
          ) : (
            <p className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">Selecione uma tabela para montar o SELECT.</p>
          )}
        </Card>

        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Perguntas simples</p>
            <h2 className="font-display text-xl font-bold text-foreground">Analise por regras</h2>
          </div>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} className={textareaClass()} />
          <Button type="button" onClick={() => void analyzeQuestion()}>
            Analisar por regras
          </Button>
          {answer ? (
            <div className="space-y-3 rounded-2xl border border-border bg-white/[0.02] p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="warning">Sem IA</Badge>
                <Badge tone="neutral">Confianca {answer.confidence}</Badge>
              </div>
              <p className="text-foreground">{answer.answer}</p>
              {answer.matches.map((match, index) => (
                <p key={`${match.table}-${match.column}-${index}`} className="text-muted">
                  <span className="font-semibold text-foreground">{match.table}.{match.column}</span> - {match.reason}
                </p>
              ))}
              {answer.relationships.map((relationship) => (
                <p key={relationship.id} className="text-muted">
                  <span className="font-semibold text-foreground">{relationship.fromTable}.{relationship.fromColumn}</span> -&gt; <span className="font-semibold text-foreground">{relationship.toTable}.{relationship.toColumn}</span>
                </p>
              ))}
              {answer.suggestedSql ? <pre className="whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{answer.suggestedSql}</pre> : null}
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  )
}

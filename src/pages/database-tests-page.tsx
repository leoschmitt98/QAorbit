import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Clipboard, Copy, Database, FileText, History, Save, Search, Trash2, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SectionHeader } from '@/components/ui/section-header'
import { useCatalogModulesQuery, useCatalogProjectsQuery } from '@/services/catalog-api'
import {
  createDatabaseTest,
  DATABASE_TEST_STATUSES,
  deleteDatabaseTest,
  updateDatabaseTest,
  useDatabaseTestsQuery,
  validateReadOnlySql,
  type DatabaseTest,
  type DatabaseTestPayload,
  type DatabaseTestStatus,
} from '@/services/database-tests-api'

type ActiveTab = 'manual' | 'new' | 'history'

const emptyForm: DatabaseTestPayload = {
  projectId: '',
  moduleId: '',
  name: '',
  scenario: '',
  objective: '',
  environment: '',
  sqlQuery: '',
  expectedResult: '',
  actualResult: '',
  status: 'Pendente',
  notes: '',
}

const manualBasics = [
  ['SELECT', 'Consulta dados sem alterar a base. E o comando principal para validacoes seguras.'],
  ['WHERE', 'Filtra os registros para encontrar exatamente o dado que importa para o teste.'],
  ['JOIN', 'Relaciona dados de tabelas diferentes, como pedido, cliente e pagamento.'],
  ['ORDER BY', 'Ordena o resultado, por exemplo pelos registros mais recentes.'],
  ['COUNT', 'Conta registros para validar quantidades e regras de negocio.'],
  ['GROUP BY', 'Agrupa informacoes para contagens por status, tipo, usuario ou periodo.'],
  ['LIKE', 'Busca textos aproximados, util quando o valor completo pode variar.'],
  ['IN', 'Busca varios valores possiveis em uma mesma condicao.'],
  ['BETWEEN', 'Filtra dados dentro de um intervalo, como datas ou valores.'],
  ['TOP / LIMIT', 'Limita a quantidade de resultados retornados para evitar consultas grandes.'],
]

const riskyCommands = ['UPDATE', 'DELETE', 'DROP', 'TRUNCATE', 'ALTER', 'INSERT']

const qaExamples = [
  {
    title: 'Verificar se um registro foi criado',
    sql: "SELECT TOP 10 *\nFROM Agendamentos\nWHERE ClienteNome LIKE '%Joao%'\nORDER BY DataCriacao DESC;",
  },
  {
    title: 'Verificar se um status foi alterado',
    sql: "SELECT Id, Status, AtualizadoEm\nFROM Pedidos\nWHERE Id = '12345';",
  },
  {
    title: 'Verificar permissao de usuario',
    sql: "SELECT u.Nome, p.Nome AS Permissao\nFROM Usuarios u\nJOIN UsuarioPermissoes up ON up.UsuarioId = u.Id\nJOIN Permissoes p ON p.Id = up.PermissaoId\nWHERE u.Email = 'qa@exemplo.com';",
  },
  {
    title: 'Contar registros de uma regra',
    sql: "SELECT Status, COUNT(*) AS Total\nFROM Matriculas\nWHERE DataCriacao BETWEEN '2026-05-01' AND '2026-05-31'\nGROUP BY Status;",
  },
]

const statusTone: Record<DatabaseTestStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info'> = {
  Pendente: 'neutral',
  Aprovado: 'success',
  Reprovado: 'danger',
  'Precisa analise': 'warning',
}

function textareaClass(extra = '') {
  return `min-h-24 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40 ${extra}`
}

function sqlLiteral(value: string) {
  return value.replace(/'/g, "''")
}

function buildSuggestedSelect(input: {
  intent: string
  tableName: string
  mainField: string
  searchedValue: string
  statusField: string
  startDate: string
  endDate: string
}) {
  const tableName = input.tableName.trim() || 'NomeDaTabela'
  const mainField = input.mainField.trim()
  const searchedValue = input.searchedValue.trim()
  const statusField = input.statusField.trim()
  const where: string[] = []

  if (mainField && searchedValue) {
    where.push(`${mainField} LIKE '%${sqlLiteral(searchedValue)}%'`)
  }
  if (statusField) {
    where.push(`${statusField} IS NOT NULL`)
  }
  if (input.startDate && input.endDate) {
    where.push(`DataCriacao BETWEEN '${input.startDate}' AND '${input.endDate}'`)
  } else if (input.startDate) {
    where.push(`DataCriacao >= '${input.startDate}'`)
  } else if (input.endDate) {
    where.push(`DataCriacao <= '${input.endDate}'`)
  }

  return [
    'SELECT *',
    `FROM ${tableName}`,
    where.length ? `WHERE ${where.join('\n  AND ')}` : '',
    'ORDER BY DataCriacao DESC;',
  ].filter(Boolean).join('\n')
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString('pt-BR') : '-'
}

export function DatabaseTestsPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('manual')
  const [form, setForm] = useState<DatabaseTestPayload>(emptyForm)
  const [editingId, setEditingId] = useState('')
  const [message, setMessage] = useState('')
  const [filters, setFilters] = useState({ projectId: '', moduleId: '', status: '', search: '' })
  const [selectedTest, setSelectedTest] = useState<DatabaseTest | null>(null)
  const [suggestionInput, setSuggestionInput] = useState({
    intent: '',
    tableName: '',
    mainField: '',
    searchedValue: '',
    statusField: '',
    startDate: '',
    endDate: '',
  })

  const projectsQuery = useCatalogProjectsQuery()
  const formModulesQuery = useCatalogModulesQuery(form.projectId)
  const filterModulesQuery = useCatalogModulesQuery(filters.projectId)
  const testsQuery = useDatabaseTestsQuery(filters)
  const projects = projectsQuery.data ?? []
  const formModules = formModulesQuery.data ?? []
  const filterModules = filterModulesQuery.data ?? []
  const tests = testsQuery.data ?? []

  const sqlValidationMessage = useMemo(() => validateReadOnlySql(form.sqlQuery), [form.sqlQuery])

  useEffect(() => {
    if (form.moduleId && !formModules.some((module) => module.id === form.moduleId)) {
      setForm((current) => ({ ...current, moduleId: '' }))
    }
  }, [form.moduleId, formModules])

  useEffect(() => {
    if (filters.moduleId && !filterModules.some((module) => module.id === filters.moduleId)) {
      setFilters((current) => ({ ...current, moduleId: '' }))
    }
  }, [filterModules, filters.moduleId])

  function updateForm<Key extends keyof DatabaseTestPayload>(key: Key, value: DatabaseTestPayload[Key]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function fillFromRecord(record: DatabaseTest) {
    setForm({
      projectId: record.projectId,
      moduleId: record.moduleId,
      name: record.name,
      scenario: record.scenario,
      objective: record.objective,
      environment: record.environment,
      sqlQuery: record.sqlQuery,
      expectedResult: record.expectedResult,
      actualResult: record.actualResult,
      status: record.status,
      notes: record.notes,
    })
    setEditingId(record.id)
    setSelectedTest(record)
    setActiveTab('new')
    setMessage(`Editando ${record.name}.`)
  }

  function clearForm() {
    setForm(emptyForm)
    setEditingId('')
    setMessage('Formulario limpo para um novo teste.')
  }

  async function saveTest(nextStatus?: DatabaseTestStatus) {
    if (!form.name.trim() || !form.projectId) {
      setMessage('Nome do teste e projeto sao obrigatorios.')
      return
    }
    const validation = validateReadOnlySql(form.sqlQuery)
    if (validation) {
      setMessage(validation)
      return
    }

    const payload = { ...form, status: nextStatus || form.status }
    try {
      const saved = editingId ? await updateDatabaseTest(editingId, payload) : await createDatabaseTest(payload)
      setForm({
        projectId: saved.projectId,
        moduleId: saved.moduleId,
        name: saved.name,
        scenario: saved.scenario,
        objective: saved.objective,
        environment: saved.environment,
        sqlQuery: saved.sqlQuery,
        expectedResult: saved.expectedResult,
        actualResult: saved.actualResult,
        status: saved.status,
        notes: saved.notes,
      })
      setEditingId(saved.id)
      setSelectedTest(saved)
      await testsQuery.refetch()
      setMessage(nextStatus ? `Teste marcado como ${nextStatus}.` : 'Teste salvo com sucesso.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel salvar o teste.')
    }
  }

  async function removeSelectedTest() {
    if (!selectedTest) return
    try {
      await deleteDatabaseTest(selectedTest.id)
      setSelectedTest(null)
      if (editingId === selectedTest.id) clearForm()
      await testsQuery.refetch()
      setMessage('Teste removido do historico.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel remover o teste.')
    }
  }

  async function copySql() {
    await navigator.clipboard.writeText(form.sqlQuery)
    setMessage('Consulta copiada.')
  }

  function generateSuggestion() {
    const suggested = buildSuggestedSelect(suggestionInput)
    updateForm('sqlQuery', suggested)
    if (!form.name.trim() && suggestionInput.intent.trim()) updateForm('name', suggestionInput.intent.trim())
    setMessage('Sugestao de SELECT gerada. Revise antes de usar como evidencia.')
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Dados"
        title="Testes com Banco"
        description="Aprenda, planeje e registre validacoes de banco de dados com foco em consultas seguras de leitura."
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'manual', label: 'Manual', icon: FileText },
          { id: 'new', label: 'Novo Teste', icon: Database },
          { id: 'history', label: 'Historico', icon: History },
        ].map(({ id, label, icon: Icon }) => (
          <Button key={id} type="button" variant={activeTab === id ? 'primary' : 'secondary'} onClick={() => setActiveTab(id as ActiveTab)}>
            <Icon className="mr-2 h-4 w-4" />
            {label}
          </Button>
        ))}
      </div>

      {message ? <div className="rounded-2xl border border-border bg-white/[0.03] p-4 text-sm text-muted">{message}</div> : null}

      {activeTab === 'manual' ? (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Manual guiado</p>
                <h2 className="font-display text-xl font-bold text-foreground">Banco de dados para QA</h2>
              </div>
              <Badge tone="success">Somente leitura</Badge>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {[
                ['O que e', 'Teste com banco de dados e validar diretamente os registros gravados, alterados ou relacionados apos uma acao no sistema.'],
                ['Por que saber', 'Ajuda o QA a confirmar se a tela refletiu a regra real, investigar bugs e conversar melhor com devs e DBAs.'],
                ['Quando usar', 'Use quando a regra depende de persistencia, status, permissoes, auditoria, integracoes ou contagens.'],
                ['Cuidados', 'Evite bases produtivas, limite resultados, filtre bem, preserve dados sensiveis e registre evidencias com contexto.'],
                ['Consultar x alterar', 'SELECT consulta. UPDATE, DELETE, INSERT e comandos similares alteram estrutura ou dados e exigem autorizacao.'],
                ['Boa pratica inicial', 'Comece com SELECT simples, valide poucos campos, compare antes/depois e peça revisao quando houver duvida.'],
              ].map(([title, text]) => (
                <div key={title} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <p className="font-semibold text-foreground">{title}</p>
                  <p className="mt-2 text-sm text-muted">{text}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Comandos SQL basicos</p>
              <h2 className="font-display text-xl font-bold text-foreground">Leitura e investigacao</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {manualBasics.map(([command, description]) => (
                <div key={command} className="rounded-2xl border border-border bg-black/20 p-4">
                  <Badge tone="info">{command}</Badge>
                  <p className="mt-3 text-sm text-muted">{description}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Comandos perigosos</p>
                <h2 className="font-display text-xl font-bold text-foreground">Bloqueados na primeira versao</h2>
              </div>
              <Badge tone="warning">SELECT / WITH</Badge>
            </div>
            <p className="text-sm text-muted">
              O foco inicial do QA Orbit e orientar consultas seguras de leitura. Comandos que alteram dados, tabelas ou executam rotinas devem ser usados somente por pessoas autorizadas.
            </p>
            <div className="flex flex-wrap gap-2">
              {riskyCommands.map((command) => <Badge key={command} tone="danger">{command}</Badge>)}
            </div>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Cenarios comuns de QA</p>
              <h2 className="font-display text-xl font-bold text-foreground">Exemplos simples</h2>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              {qaExamples.map((example) => (
                <div key={example.title} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <p className="font-semibold text-foreground">{example.title}</p>
                  <pre className="mt-3 max-h-52 overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{example.sql}</pre>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {activeTab === 'new' ? (
        <div className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Cadastro de validacao</p>
                <h2 className="font-display text-xl font-bold text-foreground">{editingId ? 'Editar teste com banco' : 'Novo teste com banco'}</h2>
              </div>
              <Badge tone={statusTone[form.status]}>{form.status}</Badge>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Input value={form.name} onChange={(event) => updateForm('name', event.target.value)} placeholder="Nome do teste" />
              <Input value={form.environment} onChange={(event) => updateForm('environment', event.target.value)} placeholder="Banco/ambiente utilizado" />
              <select value={form.projectId} onChange={(event) => updateForm('projectId', event.target.value)} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40">
                <option value="">{projectsQuery.isLoading ? 'Carregando projetos...' : 'Projeto'}</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.nome}</option>)}
              </select>
              <select value={form.moduleId} onChange={(event) => updateForm('moduleId', event.target.value)} disabled={!form.projectId} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40 disabled:opacity-60">
                <option value="">{form.projectId ? 'Modulo' : 'Selecione um projeto primeiro'}</option>
                {formModules.map((module) => <option key={module.id} value={module.id}>{module.nome}</option>)}
              </select>
            </div>

            <textarea value={form.scenario} onChange={(event) => updateForm('scenario', event.target.value)} className={textareaClass()} placeholder="Cenario testado" />
            <textarea value={form.objective} onChange={(event) => updateForm('objective', event.target.value)} className={textareaClass()} placeholder="Objetivo da validacao" />
            <textarea value={form.sqlQuery} onChange={(event) => updateForm('sqlQuery', event.target.value)} className={textareaClass('min-h-44 font-mono')} placeholder="Consulta SQL iniciando com SELECT ou WITH" />
            {sqlValidationMessage ? <p className="text-sm font-semibold text-lime-100">{sqlValidationMessage}</p> : null}

            <div className="grid gap-4 xl:grid-cols-2">
              <textarea value={form.expectedResult} onChange={(event) => updateForm('expectedResult', event.target.value)} className={textareaClass()} placeholder="Resultado esperado" />
              <textarea value={form.actualResult} onChange={(event) => updateForm('actualResult', event.target.value)} className={textareaClass()} placeholder="Resultado obtido" />
            </div>

            <div className="grid gap-4 xl:grid-cols-[0.5fr,1.5fr]">
              <select value={form.status} onChange={(event) => updateForm('status', event.target.value as DatabaseTestStatus)} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40">
                {DATABASE_TEST_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <Input value={form.notes} onChange={(event) => updateForm('notes', event.target.value)} placeholder="Observacoes" />
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void saveTest()}>
                <Save className="mr-2 h-4 w-4" />
                Salvar teste
              </Button>
              <Button type="button" variant="secondary" onClick={clearForm}>
                <Trash2 className="mr-2 h-4 w-4" />
                Limpar formulario
              </Button>
              <Button type="button" variant="secondary" onClick={() => void copySql()} disabled={!form.sqlQuery}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar consulta
              </Button>
              <Button type="button" variant="secondary" onClick={() => void saveTest('Aprovado')}>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Marcar como aprovado
              </Button>
              <Button type="button" variant="secondary" onClick={() => void saveTest('Reprovado')}>
                <XCircle className="mr-2 h-4 w-4" />
                Marcar como reprovado
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Sugestao Guiada de Consulta</p>
              <h2 className="font-display text-xl font-bold text-foreground">Gerador de SELECT</h2>
            </div>
            <textarea value={suggestionInput.intent} onChange={(event) => setSuggestionInput((current) => ({ ...current, intent: event.target.value }))} className={textareaClass()} placeholder="O que deseja validar?" />
            <Input value={suggestionInput.tableName} onChange={(event) => setSuggestionInput((current) => ({ ...current, tableName: event.target.value }))} placeholder="Nome aproximado da tabela" />
            <Input value={suggestionInput.mainField} onChange={(event) => setSuggestionInput((current) => ({ ...current, mainField: event.target.value }))} placeholder="Campo principal" />
            <Input value={suggestionInput.searchedValue} onChange={(event) => setSuggestionInput((current) => ({ ...current, searchedValue: event.target.value }))} placeholder="Valor pesquisado" />
            <Input value={suggestionInput.statusField} onChange={(event) => setSuggestionInput((current) => ({ ...current, statusField: event.target.value }))} placeholder="Campo de status, se existir" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input type="date" value={suggestionInput.startDate} onChange={(event) => setSuggestionInput((current) => ({ ...current, startDate: event.target.value }))} />
              <Input type="date" value={suggestionInput.endDate} onChange={(event) => setSuggestionInput((current) => ({ ...current, endDate: event.target.value }))} />
            </div>
            <Button type="button" onClick={generateSuggestion}>
              <Clipboard className="mr-2 h-4 w-4" />
              Gerar sugestao de SELECT
            </Button>
            <p className="text-sm text-muted">A consulta gerada e apenas uma sugestao editavel. Revise nomes de tabela, campos e filtros antes de registrar a evidencia.</p>
          </Card>
        </div>
      ) : null}

      {activeTab === 'history' ? (
        <div className="grid gap-6 xl:grid-cols-[0.95fr,1.05fr]">
          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Historico</p>
              <h2 className="font-display text-xl font-bold text-foreground">Testes salvos</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <select value={filters.projectId} onChange={(event) => setFilters((current) => ({ ...current, projectId: event.target.value, moduleId: '' }))} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40">
                <option value="">Todos os projetos</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.nome}</option>)}
              </select>
              <select value={filters.moduleId} onChange={(event) => setFilters((current) => ({ ...current, moduleId: event.target.value }))} disabled={!filters.projectId} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40 disabled:opacity-60">
                <option value="">Todos os modulos</option>
                {filterModules.map((module) => <option key={module.id} value={module.id}>{module.nome}</option>)}
              </select>
              <select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40">
                <option value="">Todos os status</option>
                {DATABASE_TEST_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-muted" />
                <Input className="pl-10" value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Texto livre" />
              </div>
            </div>

            <div className="space-y-3">
              {tests.map((test) => (
                <button key={test.id} type="button" onClick={() => setSelectedTest(test)} className="w-full rounded-2xl border border-border bg-white/[0.02] p-4 text-left transition hover:border-accent/30">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{test.name}</p>
                      <p className="mt-1 text-sm text-muted">{test.projectName}{test.moduleName ? ` / ${test.moduleName}` : ''}</p>
                      <p className="mt-2 line-clamp-2 text-sm text-muted">{test.objective || test.scenario || 'Sem objetivo informado.'}</p>
                    </div>
                    <Badge tone={statusTone[test.status]}>{test.status}</Badge>
                  </div>
                </button>
              ))}
              {!tests.length ? <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">{testsQuery.isLoading ? 'Carregando...' : 'Nenhum teste encontrado.'}</div> : null}
            </div>
          </Card>

          <Card className="space-y-4">
            {selectedTest ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted">Detalhes</p>
                    <h2 className="font-display text-xl font-bold text-foreground">{selectedTest.name}</h2>
                  </div>
                  <Badge tone={statusTone[selectedTest.status]}>{selectedTest.status}</Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <p className="text-sm text-muted">Projeto: <span className="text-foreground">{selectedTest.projectName || '-'}</span></p>
                  <p className="text-sm text-muted">Modulo: <span className="text-foreground">{selectedTest.moduleName || '-'}</span></p>
                  <p className="text-sm text-muted">Ambiente: <span className="text-foreground">{selectedTest.environment || '-'}</span></p>
                  <p className="text-sm text-muted">Atualizado: <span className="text-foreground">{formatDate(selectedTest.updatedAt)}</span></p>
                </div>
                <div className="space-y-3 text-sm text-muted">
                  <p><span className="font-semibold text-foreground">Cenario:</span> {selectedTest.scenario || '-'}</p>
                  <p><span className="font-semibold text-foreground">Objetivo:</span> {selectedTest.objective || '-'}</p>
                  <p><span className="font-semibold text-foreground">Esperado:</span> {selectedTest.expectedResult || '-'}</p>
                  <p><span className="font-semibold text-foreground">Obtido:</span> {selectedTest.actualResult || '-'}</p>
                  <p><span className="font-semibold text-foreground">Observacoes:</span> {selectedTest.notes || '-'}</p>
                </div>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{selectedTest.sqlQuery || 'Sem consulta registrada.'}</pre>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" onClick={() => fillFromRecord(selectedTest)}>Editar</Button>
                  <Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(selectedTest.sqlQuery)}>Copiar consulta</Button>
                  <Button type="button" variant="ghost" onClick={() => void removeSelectedTest()}>Excluir</Button>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                Selecione um teste salvo para ver os detalhes, editar ou copiar a consulta.
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  )
}

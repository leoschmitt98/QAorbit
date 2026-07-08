import { useMemo, useState } from 'react'
import { FileText, GitCompareArrows, History, Plus, Printer, RadioTower, Trash2 } from 'lucide-react'
import { SqlCapturePanel } from '@/components/sql-quality/sql-capture-panel'
import {
  SqlAnalysisForm,
  SqlComparisonPanel,
  SqlFindingsTable,
  SqlMetricsCards,
  SqlQueriesTable,
  SqlTechnicalReportPreview,
} from '@/components/sql-quality/sql-quality-components'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { useCatalogProjectsQuery } from '@/services/catalog-api'
import { useDatabaseExplorerSchemasQuery } from '@/services/database-explorer-api'
import {
  compareSqlQualityAnalyses,
  createSqlQualityAnalysis,
  deleteSqlQualityAnalysis,
  getSqlQualityAnalysis,
  previewSqlQualityAnalysis,
  useSqlQualityAnalysesQuery,
  type SqlQualityAnalysis,
  type SqlQualityComparisonResult,
  type SqlQualityPayload,
  type SqlQualityQuery,
} from '@/services/sql-quality-analyzer-api'

type ActiveTab = 'capture' | 'new' | 'history' | 'comparison'

const quickSteps = [
  {
    title: 'Defina o contexto',
    description: 'Informe nome, projeto, ambiente, origem da captura e, se desejar, o schema importado no Database Explorer.',
  },
  {
    title: 'Cole SQL e metricas',
    description: 'Cole as consultas capturadas e, opcionalmente, as linhas no formato Query | Duration | CPU | Reads | Writes.',
  },
  {
    title: 'Analise e salve',
    description: 'Revise o ranking, os riscos de performance e os alertas de tipagem antes de salvar a captura no historico.',
  },
  {
    title: 'Compare e documente',
    description: 'Compare Master com Hotfix ou HML e gere a evidencia tecnica para imprimir ou salvar como PDF.',
  },
]

const emptyForm: SqlQualityPayload = {
  name: '',
  projectId: '',
  schemaId: '',
  environment: 'Master',
  source: 'Manual',
  rawSql: '',
  rawMetrics: '',
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString('pt-BR') : '-'
}

export function SqlQualityAnalyzerPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('new')
  const [form, setForm] = useState<SqlQualityPayload>(emptyForm)
  const [previewQueries, setPreviewQueries] = useState<SqlQualityQuery[]>([])
  const [selectedAnalysis, setSelectedAnalysis] = useState<SqlQualityAnalysis | null>(null)
  const [masterAnalysisId, setMasterAnalysisId] = useState('')
  const [hotfixAnalysisId, setHotfixAnalysisId] = useState('')
  const [comparison, setComparison] = useState<SqlQualityComparisonResult | null>(null)
  const [showReport, setShowReport] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Cole uma captura para iniciar a analise local.')

  const projectsQuery = useCatalogProjectsQuery()
  const schemasQuery = useDatabaseExplorerSchemasQuery()
  const analysesQuery = useSqlQualityAnalysesQuery()
  const analyses = analysesQuery.data ?? []
  const projects = projectsQuery.data ?? []
  const schemas = schemasQuery.data ?? []
  const displayedQueries = selectedAnalysis?.queries ?? previewQueries
  const findings = useMemo(() => displayedQueries.flatMap((query) => query.findings), [displayedQueries])
  const masterOptions = analyses.filter((analysis) => analysis.environment === 'Master')
  const hotfixOptions = analyses.filter((analysis) => ['Hotfix', 'HML'].includes(analysis.environment))
  const currentTutorialStep = useMemo(() => {
    if (comparison || showReport) return 3
    if (selectedAnalysis || previewQueries.length > 0) return 2
    if (form.projectId || form.rawSql.trim()) return 1
    return 0
  }, [comparison, form.projectId, form.rawSql, previewQueries.length, selectedAnalysis, showReport])

  async function handlePreview() {
    setBusy(true)
    try {
      const result = await previewSqlQualityAnalysis(form)
      setPreviewQueries(result.queries)
      setSelectedAnalysis(null)
      setShowReport(false)
      setMessage(`${result.queries.length} consulta(s) identificada(s). ${result.schemaId ? 'Tipagem cruzada com o schema importado.' : 'Nenhum schema do projeto foi encontrado.'}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel analisar a captura.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSave() {
    setBusy(true)
    try {
      const analysis = await createSqlQualityAnalysis(form)
      setSelectedAnalysis(analysis)
      setPreviewQueries(analysis.queries)
      setShowReport(false)
      await analysesQuery.refetch()
      setMessage(`Analise ${analysis.name} salva com sucesso.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel salvar a analise.')
    } finally {
      setBusy(false)
    }
  }

  async function openAnalysis(id: string) {
    setBusy(true)
    try {
      const analysis = await getSqlQualityAnalysis(id)
      setSelectedAnalysis(analysis)
      setPreviewQueries(analysis.queries)
      setShowReport(false)
      setMessage(`Analise ${analysis.name} carregada.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel abrir a analise.')
    } finally {
      setBusy(false)
    }
  }

  async function removeAnalysis(id: string) {
    setBusy(true)
    try {
      await deleteSqlQualityAnalysis(id)
      if (selectedAnalysis?.id === id) setSelectedAnalysis(null)
      if (masterAnalysisId === id) setMasterAnalysisId('')
      if (hotfixAnalysisId === id) setHotfixAnalysisId('')
      setComparison(null)
      await analysesQuery.refetch()
      setMessage('Analise removida.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel excluir a analise.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCompare() {
    if (!masterAnalysisId || !hotfixAnalysisId) {
      setMessage('Selecione uma analise Master e uma analise Hotfix ou HML.')
      return
    }
    setBusy(true)
    try {
      const result = await compareSqlQualityAnalyses(masterAnalysisId, hotfixAnalysisId)
      setComparison(result)
      setSelectedAnalysis(result.hotfixAnalysis)
      setPreviewQueries(result.hotfixAnalysis.queries)
      setShowReport(false)
      setMessage(`${result.summary.total} consulta(s) semelhante(s) comparada(s).`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel comparar as analises.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Dados e Banco"
        title="SQL Quality Analyzer"
        description="Analise consultas capturadas, encontre riscos de performance e tipagem e compare Master com Hotfix ou HML sem executar SQL."
        action={
          selectedAnalysis ? (
            <Button type="button" onClick={() => setShowReport((current) => !current)}>
              <FileText className="mr-2 h-4 w-4" />
              Gerar evidencia tecnica
            </Button>
          ) : undefined
        }
      />

      <QuickTutorial
        title="Como usar esta aba"
        description="Use este fluxo para transformar capturas do Profiler, Extended Events ou consultas manuais em uma evidencia tecnica comparavel e rastreavel."
        steps={quickSteps}
        currentStep={currentTutorialStep}
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'new', label: 'Nova analise', icon: Plus },
          { id: 'capture', label: 'Captura SQL', icon: RadioTower },
          { id: 'history', label: 'Historico', icon: History },
          { id: 'comparison', label: 'Master x Hotfix', icon: GitCompareArrows },
        ].map(({ id, label, icon: Icon }) => (
          <Button key={id} type="button" variant={activeTab === id ? 'primary' : 'secondary'} onClick={() => setActiveTab(id as ActiveTab)}>
            <Icon className="mr-2 h-4 w-4" />
            {label}
          </Button>
        ))}
      </div>

      {activeTab !== 'capture' ? (
        <div className="rounded-2xl border border-border bg-white/[0.03] p-4 text-sm text-muted">{message}</div>
      ) : null}

      {activeTab === 'new' ? (
        <SqlAnalysisForm
          value={form}
          projects={projects}
          schemas={schemas}
          busy={busy}
          onChange={setForm}
          onPreview={() => void handlePreview()}
          onSave={() => void handleSave()}
        />
      ) : null}

      {activeTab === 'capture' ? (
        <SqlCapturePanel
          projects={projects}
          schemas={schemas}
          onOpenManual={() => setActiveTab('new')}
          onAnalysisImported={(analysis) => {
            setSelectedAnalysis(analysis)
            setPreviewQueries(analysis.queries)
            setShowReport(false)
            void analysesQuery.refetch()
          }}
        />
      ) : null}

      {activeTab === 'history' ? (
        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Capturas persistidas</p>
            <h2 className="font-display text-xl font-bold text-foreground">Historico de analises</h2>
          </div>
          <div className="space-y-3">
            {analyses.map((analysis) => (
              <div key={analysis.id} className="rounded-2xl border border-border bg-black/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => void openAnalysis(analysis.id)} className="min-w-0 flex-1 text-left">
                    <p className="font-semibold text-foreground">{analysis.name}</p>
                    <p className="mt-1 text-sm text-muted">{analysis.projectName} · {analysis.environment} · {analysis.source}</p>
                    <p className="mt-2 text-xs text-muted">{analysis.totalQueries} consultas · {analysis.criticalQueries} criticas · {analysis.totalFindings} findings</p>
                    <p className="mt-1 text-xs text-muted">{formatDate(analysis.updatedAt)}</p>
                  </button>
                  <div className="flex items-center gap-2">
                    <Badge tone={analysis.criticalQueries > 0 ? 'danger' : 'success'}>{analysis.environment}</Badge>
                    <button type="button" onClick={() => void removeAnalysis(analysis.id)} className="rounded-xl p-2 text-muted hover:bg-white/[0.05] hover:text-foreground" aria-label={`Excluir ${analysis.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {!analyses.length ? <p className="text-sm text-muted">{analysesQuery.isLoading ? 'Carregando...' : 'Nenhuma analise salva.'}</p> : null}
          </div>
        </Card>
      ) : null}

      {activeTab === 'comparison' ? (
        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Capturas equivalentes</p>
            <h2 className="font-display text-xl font-bold text-foreground">Selecionar ambientes</h2>
          </div>
          <div className="space-y-4">
            <select value={masterAnalysisId} onChange={(event) => setMasterAnalysisId(event.target.value)} className="h-11 rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground">
              <option value="">Analise Master</option>
              {masterOptions.map((analysis) => <option key={analysis.id} value={analysis.id}>{analysis.name} · {analysis.projectName}</option>)}
            </select>
            <select value={hotfixAnalysisId} onChange={(event) => setHotfixAnalysisId(event.target.value)} className="h-11 rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground">
              <option value="">Analise Hotfix/HML</option>
              {hotfixOptions.map((analysis) => <option key={analysis.id} value={analysis.id}>{analysis.name} · {analysis.environment} · {analysis.projectName}</option>)}
            </select>
            <Button type="button" onClick={() => void handleCompare()} disabled={busy}>Comparar</Button>
          </div>
        </Card>
      ) : null}

      {activeTab !== 'capture' ? (
        <>
          <SqlMetricsCards queries={displayedQueries} comparison={comparison} />
          <SqlQueriesTable queries={displayedQueries} />
          <div className="space-y-6">
            <SqlFindingsTable findings={findings} />
            <SqlComparisonPanel result={comparison} />
          </div>
        </>
      ) : null}

      {showReport && selectedAnalysis ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Imprimir / salvar PDF
            </Button>
          </div>
          <SqlTechnicalReportPreview analysis={selectedAnalysis} comparison={comparison} />
        </div>
      ) : null}
    </div>
  )
}

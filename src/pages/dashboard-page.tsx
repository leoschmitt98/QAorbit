import { useMemo } from 'react'
import { Activity, AlertTriangle, Clock3, Code2, Gauge, Map, PlaySquare, RadioTower, ShieldCheck, TimerReset, WandSparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { LoadingState } from '@/components/shared/loading-state'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { GlowButton } from '@/components/ui/glow-button'
import { ProgressBar } from '@/components/ui/progress-bar'
import { SectionHeader } from '@/components/ui/section-header'
import { StatCard } from '@/components/ui/stat-card'
import { useProjectScope } from '@/hooks/use-project-scope'
import { listAutomationRuns } from '@/services/cypress-builder-api'
import { listSmartRecorderSessions, type SmartRecorderSessionSummary } from '@/services/smart-recorder-api'
import type { AutomationRunHistory } from '@/types/cypress-builder'
import { formatCompactNumber, formatDate } from '@/utils/format'

const automationStages = [
  {
    title: 'Smart Recorder',
    description: 'Captura interacoes reais, URL, acao, seletor recomendado e fallback tecnico.',
    to: '/automation/smart-recorder',
    icon: RadioTower,
  },
  {
    title: 'Blueprint de Automacao',
    description: 'Organiza passos, regras, dados de teste e confianca dos seletores antes da geracao.',
    to: '/automation/blueprint',
    icon: Map,
  },
  {
    title: 'Automation Builder',
    description: 'Transforma blueprints em codigo Cypress, Playwright ou Selenium com avisos de risco.',
    to: '/automation/automation-builder',
    icon: Code2,
  },
  {
    title: 'QA Runner',
    description: 'Executa suites, registra logs e encaminha falhas para correcao assistida.',
    to: '/automation/qa-runner',
    icon: PlaySquare,
  },
]

const supportedFrameworks = ['Cypress', 'Playwright', 'Selenium']

function formatDuration(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s'
  if (ms < 1000) return `${ms}ms`
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`
}

function statusTone(status: string) {
  if (status === 'passed') return 'success'
  if (status === 'failed' || status === 'error') return 'danger'
  if (status === 'partial') return 'warning'
  return 'neutral'
}

function estimateSavedTime(flows: SmartRecorderSessionSummary[], runs: AutomationRunHistory[]) {
  const minutesFromRecordedFlows = flows.reduce((total, flow) => total + Math.max(flow.stepsCount, 1) * 4, 0)
  const minutesFromRuns = runs.reduce((total, run) => total + Math.max(run.total, 1) * 8, 0)
  return Math.round((minutesFromRecordedFlows + minutesFromRuns) / 60)
}

export function DashboardPage() {
  const { selectedProjectId } = useProjectScope()
  const flowsQuery = useQuery({
    queryKey: ['automation-dashboard-recorder-sessions', selectedProjectId],
    queryFn: () => listSmartRecorderSessions(selectedProjectId),
  })
  const runsQuery = useQuery({
    queryKey: ['automation-dashboard-runs'],
    queryFn: () => listAutomationRuns(30),
  })

  const allFlows = flowsQuery.data ?? []
  const allRuns = runsQuery.data?.runs ?? []
  const flows = allFlows
  const runs = allRuns
  const latestRun = runs[0] ?? null
  const totalExecutions = runs.reduce((total, run) => total + Math.max(run.total, 1), 0)
  const passedExecutions = runs.reduce((total, run) => total + (run.passed || (run.status === 'passed' ? Math.max(run.total, 1) : 0)), 0)
  const failedExecutions = runs.reduce((total, run) => total + (run.failed || (run.status === 'failed' || run.status === 'error' ? Math.max(run.total, 1) : 0)), 0)
  const successRate = totalExecutions ? Math.round((passedExecutions / totalExecutions) * 100) : 0
  const generatedAutomations = Math.max(
    runs.filter((run) => run.type === 'single' || run.type === 'battery').length,
    flows.filter((flow) => flow.status === 'finalized').length,
  )
  const fragileSelectors = flows.reduce((total, flow) => total + flow.fragileSelectorsCount, 0)
  const savedHours = estimateSavedTime(flows, runs)

  const recentFlows = useMemo(
    () =>
      [...flows]
        .sort((left, right) => new Date(right.updatedAt || '').getTime() - new Date(left.updatedAt || '').getTime())
        .slice(0, 4),
    [flows],
  )

  const recentRuns = useMemo(
    () => [...runs].sort((left, right) => new Date(right.createdAt || '').getTime() - new Date(left.createdAt || '').getTime()).slice(0, 4),
    [runs],
  )

  if (flowsQuery.isLoading || runsQuery.isLoading) return <LoadingState />

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="QA Orbit Automation"
        title="Dashboard Automation"
        description="Grave fluxos, gere scripts e execute automacoes em um unico ambiente especializado em testes automatizados."
        action={
          <Link to="/automation/smart-recorder">
            <GlowButton>
              <WandSparkles className="mr-2 h-4 w-4" />
              Gravar novo fluxo
            </GlowButton>
          </Link>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Link to="/automation/smart-recorder">
          <StatCard icon={RadioTower} label="Fluxos gravados" value={String(flows.length)} helper="Capturas prontas para virar blueprint" />
        </Link>
        <Link to="/automation/automation-builder">
          <StatCard icon={Code2} label="Automacoes geradas" value={String(generatedAutomations)} helper="Blueprints ou suites preparados" />
        </Link>
        <Link to="/automation/qa-runner">
          <StatCard icon={PlaySquare} label="Execucoes realizadas" value={String(totalExecutions)} helper={`${successRate}% de sucesso no historico`} />
        </Link>
        <StatCard icon={TimerReset} label="Tempo economizado" value={`${savedHours}h`} helper="Estimativa baseada em capturas e execucoes" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Fluxo principal</p>
              <h2 className="font-display text-xl font-bold text-foreground">Planejar - Gravar - Gerar - Executar</h2>
            </div>
            <Badge tone="info">Automation first</Badge>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {automationStages.map(({ title, description, to, icon: Icon }, index) => (
              <Link key={to} to={to} className="rounded-2xl border border-border bg-white/[0.02] p-4 transition hover:border-accent/30 hover:bg-accent/8">
                <div className="flex items-start gap-3">
                  <div className="rounded-2xl border border-accent/20 bg-accent/10 p-3">
                    <Icon className="h-5 w-5 text-accent" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-muted">Etapa {index + 1}</p>
                    <h3 className="mt-1 font-display text-lg font-bold text-foreground">{title}</h3>
                    <p className="mt-2 text-sm text-muted">{description}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="space-y-5">
          <div>
            <p className="text-sm text-muted">Ultima execucao</p>
            <h2 className="font-display text-xl font-bold text-foreground">{latestRun?.name || 'Nenhuma suite executada'}</h2>
          </div>
          {latestRun ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge tone={statusTone(latestRun.status)}>{latestRun.status}</Badge>
                <Badge tone="neutral">{latestRun.framework}</Badge>
                <Badge tone="neutral">{latestRun.type}</Badge>
              </div>
              <div className="grid gap-3 text-sm text-muted">
                <div className="flex items-center justify-between rounded-2xl border border-border bg-black/20 p-3">
                  <span>Total</span>
                  <span className="font-semibold text-foreground">{latestRun.total}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-border bg-black/20 p-3">
                  <span>Passaram</span>
                  <span className="font-semibold text-foreground">{latestRun.passed}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-border bg-black/20 p-3">
                  <span>Duracao</span>
                  <span className="font-semibold text-foreground">{formatDuration(latestRun.durationMs)}</span>
                </div>
              </div>
              <p className="text-xs uppercase tracking-[0.18em] text-muted/70">
                {latestRun.createdAt ? formatDate(latestRun.createdAt) : 'Data nao registrada'}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
              Rode uma suite no QA Runner ou no Automation Builder para alimentar este painel.
            </div>
          )}
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-accent" />
            <div>
              <p className="text-sm text-muted">Seletores frageis</p>
              <h2 className="font-display text-xl font-bold text-foreground">{fragileSelectors}</h2>
            </div>
          </div>
          <p className="text-sm text-muted">
            Use o Smart Recorder e o Blueprint para trocar seletores dinamicos por data-testid, name, aria-label ou estrategia de texto controlada.
          </p>
          <ProgressBar value={fragileSelectors ? Math.min(100, fragileSelectors * 10) : 6} />
        </Card>

        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-accent" />
            <div>
              <p className="text-sm text-muted">Frameworks suportados</p>
              <h2 className="font-display text-xl font-bold text-foreground">{supportedFrameworks.length}</h2>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {supportedFrameworks.map((framework) => (
              <Badge key={framework} tone="info">{framework}</Badge>
            ))}
          </div>
          <p className="text-sm text-muted">O Automation Builder gera codigo e estrutura de workspace para os principais stacks de automacao web.</p>
        </Card>

        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-accent" />
            <div>
              <p className="text-sm text-muted">Saude das execucoes</p>
              <h2 className="font-display text-xl font-bold text-foreground">{successRate}%</h2>
            </div>
          </div>
          <ProgressBar value={successRate} />
          <div className="grid grid-cols-2 gap-3 text-sm text-muted">
            <div className="rounded-2xl border border-border bg-black/20 p-3">
              <p>Passaram</p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">{passedExecutions}</p>
            </div>
            <div className="rounded-2xl border border-border bg-black/20 p-3">
              <p>Falharam</p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">{failedExecutions}</p>
            </div>
          </div>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Fluxos recentes</p>
              <h2 className="font-display text-xl font-bold text-foreground">Capturas prontas para automacao</h2>
            </div>
            <Activity className="h-5 w-5 text-accent" />
          </div>
          <div className="space-y-3">
            {recentFlows.length ? (
              recentFlows.map((flow) => (
                <div key={flow.id} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{flow.name || flow.id}</p>
                      <p className="mt-1 text-sm text-muted">{flow.environment || 'Ambiente nao informado'} - {flow.stepsCount} passo(s)</p>
                    </div>
                    <Badge tone={flow.status === 'finalized' ? 'success' : 'warning'}>{flow.status}</Badge>
                  </div>
                  <p className="mt-3 text-xs uppercase tracking-[0.18em] text-muted/70">
                    {flow.updatedAt ? formatDate(flow.updatedAt) : 'Data nao registrada'}
                  </p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                Nenhum fluxo gravado ainda. Comece pelo Smart Recorder.
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">Historico de automacao</p>
              <h2 className="font-display text-xl font-bold text-foreground">Execucoes recentes</h2>
            </div>
            <Clock3 className="h-5 w-5 text-accent" />
          </div>
          <div className="space-y-3">
            {recentRuns.length ? (
              recentRuns.map((run) => (
                <div key={run.id} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{run.name}</p>
                      <p className="mt-1 text-sm text-muted">
                        {run.framework} - {formatCompactNumber(run.total)} item(ns) - {formatDuration(run.durationMs)}
                      </p>
                    </div>
                    <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                  </div>
                  <p className="mt-3 text-xs uppercase tracking-[0.18em] text-muted/70">
                    {run.createdAt ? formatDate(run.createdAt) : 'Data nao registrada'}
                  </p>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                As execucoes aparecerao aqui depois que uma suite for rodada.
              </div>
            )}
          </div>
        </Card>
      </section>
    </div>
  )
}

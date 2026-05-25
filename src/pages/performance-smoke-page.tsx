import { type ReactNode, useMemo, useState } from 'react'
import { Copy, Gauge, Play, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { GlowButton } from '@/components/ui/glow-button'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { QA_ORBIT_INSTRUCTOR_GPT_URL } from '@/config/external-links'
import { runPerformanceSmoke } from '@/services/performance-smoke-api'
import type { PerformanceSmokePayload, PerformanceSmokeResult } from '@/types/technical-smoke'

const quickSteps = [
  { title: 'Defina o alvo', description: 'Informe URL, metodo e contexto do fluxo ou endpoint a ser medido.' },
  { title: 'Ajuste a carga', description: 'Escolha VUs, duracao e ramp-up para um smoke inicial controlado.' },
  { title: 'Rode o ensaio', description: 'O QA Orbit executa o k6 e devolve metricas iniciais de resposta e erro.' },
  { title: 'Analise e leve para IA', description: 'Use o resumo e o prompt para discutir gargalos e proximos testes.' },
]

function formatMetric(value: number | null, suffix = '') {
  if (value == null || Number.isNaN(value)) return '-'
  return `${value.toFixed(2)}${suffix}`
}

function Field({ label, children, description }: { label: string; children: ReactNode; description?: string }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {description ? <p className="text-xs text-muted">{description}</p> : null}
      {children}
    </label>
  )
}

export function PerformanceSmokePage() {
  const [form, setForm] = useState<PerformanceSmokePayload>({
    projectName: '',
    moduleName: '',
    environment: 'hml',
    name: 'Smoke inicial de performance',
    url: '',
    method: 'GET',
    headers: '',
    payload: '',
    vus: 5,
    durationSeconds: 20,
    rampUpSeconds: 5,
  })
  const [result, setResult] = useState<PerformanceSmokeResult | null>(null)
  const [message, setMessage] = useState('Configure um ensaio leve para medir latencia, erros e throughput antes de abrir uma investigacao mais profunda.')
  const [isRunning, setIsRunning] = useState(false)
  const [copyState, setCopyState] = useState<'prompt' | ''>('')

  const currentStep = useMemo(() => {
    if (result) return 3
    if (form.url.trim()) return 1
    return 0
  }, [form.url, result])

  const executionIssues = useMemo(() => {
    const issues: string[] = []
    if (!form.url.trim()) issues.push('Informe a URL do teste.')
    if (!form.name.trim()) issues.push('Dê um nome para o ensaio.')
    if (!form.projectName.trim()) issues.push('Informe ao menos o projeto para contextualizar o resultado.')
    return issues
  }, [form])

  function update<K extends keyof PerformanceSmokePayload>(key: K, value: PerformanceSmokePayload[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleRun() {
    if (executionIssues.length) {
      setMessage(executionIssues[0])
      return
    }

    setIsRunning(true)
    setResult(null)
    setMessage('Executando Performance Smoke...')

    try {
      const nextResult = await runPerformanceSmoke(form)
      setResult(nextResult)
      setMessage(nextResult.ok ? 'Performance Smoke executado com sucesso.' : 'O smoke terminou com falha. Revise logs e metricas.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel executar o Performance Smoke.')
    } finally {
      setIsRunning(false)
    }
  }

  async function handleCopyPrompt() {
    if (!result?.prompt) return
    await navigator.clipboard.writeText(result.prompt)
    setCopyState('prompt')
    setMessage('Prompt de performance copiado.')
    window.setTimeout(() => setCopyState(''), 1800)
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Ensaios Tecnicos"
        title="Performance Smoke"
        description="Rode um ensaio leve de carga e performance com k6 para medir latencia, erro e throughput sem sair do QA Orbit."
        action={
          <GlowButton onClick={() => window.open(QA_ORBIT_INSTRUCTOR_GPT_URL, '_blank', 'noopener,noreferrer')}>
            <Copy className="mr-2 h-4 w-4" />
            Abrir GPT
          </GlowButton>
        }
      />

      <QuickTutorial
        title="Como usar esta aba"
        description="Esse smoke ajuda a validar cedo se um endpoint ou fluxo esta suportando uma carga inicial aceitavel antes de partir para um teste de performance mais completo."
        steps={quickSteps}
        currentStep={currentStep}
      />

      <Card className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">{message}</Card>

      <section className="grid gap-6 xl:grid-cols-[1fr,0.95fr]">
        <div className="space-y-6">
          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Configuracao do ensaio</p>
              <h2 className="font-display text-xl font-bold text-foreground">Alvo e carga</h2>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="Projeto">
                <Input value={form.projectName} onChange={(event) => update('projectName', event.target.value)} placeholder="Sheila" />
              </Field>
              <Field label="Modulo">
                <Input value={form.moduleName} onChange={(event) => update('moduleName', event.target.value)} placeholder="Painel admin / agendamento" />
              </Field>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="Ambiente">
                <Input value={form.environment} onChange={(event) => update('environment', event.target.value)} placeholder="hml" />
              </Field>
              <Field label="Nome do ensaio">
                <Input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Smoke inicial de performance" />
              </Field>
            </div>

            <div className="grid gap-4 xl:grid-cols-[0.8fr,1.2fr]">
              <Field label="Metodo HTTP">
                <select
                  value={form.method}
                  onChange={(event) => update('method', event.target.value)}
                  className="h-12 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40"
                >
                  {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="URL alvo">
                <Input value={form.url} onChange={(event) => update('url', event.target.value)} placeholder="https://hml.exemplo.com.br/api/agendamentos" />
              </Field>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Field label="VUs">
                <Input type="number" value={String(form.vus)} onChange={(event) => update('vus', Number(event.target.value || 0))} />
              </Field>
              <Field label="Duracao (s)">
                <Input type="number" value={String(form.durationSeconds)} onChange={(event) => update('durationSeconds', Number(event.target.value || 0))} />
              </Field>
              <Field label="Ramp-up (s)">
                <Input type="number" value={String(form.rampUpSeconds)} onChange={(event) => update('rampUpSeconds', Number(event.target.value || 0))} />
              </Field>
            </div>

            <Field label="Headers" description="Um por linha, no formato Header: valor">
              <textarea
                value={form.headers}
                onChange={(event) => update('headers', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder={'Authorization: Bearer ...\nContent-Type: application/json'}
              />
            </Field>

            <Field label="Payload (opcional)">
              <textarea
                value={form.payload}
                onChange={(event) => update('payload', event.target.value)}
                className="min-h-[140px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder='{"clienteId":1}'
              />
            </Field>

            {executionIssues.length ? (
              <div className="rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4 text-sm text-amber-100">
                <p className="font-semibold text-foreground">Antes de executar</p>
                <ul className="mt-2 space-y-1">{executionIssues.map((issue) => <li key={issue}>- {issue}</li>)}</ul>
              </div>
            ) : null}

            <GlowButton onClick={() => void handleRun()} disabled={isRunning}>
              {isRunning ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
              Rodar Performance Smoke
            </GlowButton>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-accent" />
              <h2 className="font-display text-xl font-bold text-foreground">Metricas principais</h2>
            </div>

            {result ? (
              <div className="grid gap-3 md:grid-cols-2">
                <Metric label="Requests" value={result.summary.requests != null ? String(result.summary.requests) : '-'} />
                <Metric label="Erro %" value={result.summary.errorRate != null ? `${(result.summary.errorRate * 100).toFixed(2)}%` : '-'} />
                <Metric label="Avg" value={formatMetric(result.summary.requestDuration.averageMs, ' ms')} />
                <Metric label="P95" value={formatMetric(result.summary.requestDuration.p95Ms, ' ms')} />
                <Metric label="P99" value={formatMetric(result.summary.requestDuration.p99Ms, ' ms')} />
                <Metric label="Req/s" value={formatMetric(result.summary.httpReqsPerSecond)} />
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">As metricas aparecem aqui depois da primeira execucao.</div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Prompt gerado automaticamente</p>
                <h2 className="font-display text-xl font-bold text-foreground">Analise para IA</h2>
              </div>
              <GlowButton onClick={handleCopyPrompt} disabled={!result?.prompt}>
                <Copy className="mr-2 h-4 w-4" />
                {copyState === 'prompt' ? 'Copiado' : 'Copiar prompt'}
              </GlowButton>
            </div>

            <div className="rounded-3xl border border-border bg-black/20 p-5 whitespace-pre-wrap text-sm leading-7 text-foreground">
              {result?.prompt || 'O prompt de analise aparece aqui depois da execucao.'}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={result?.ok ? 'success' : result ? 'danger' : 'neutral'}>
                {result ? result.status : 'Aguardando execucao'}
              </Badge>
              {result?.warnings?.map((warning) => (
                <Badge key={warning} tone="warning">
                  {warning}
                </Badge>
              ))}
            </div>

            <pre className="max-h-[320px] overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {result ? [result.command, result.stdout, result.stderr].filter(Boolean).join('\n\n') : 'Os logs do k6 aparecem aqui depois da primeira execucao.'}
            </pre>
          </Card>
        </div>
      </section>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-black/20 p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold text-foreground">{value}</p>
    </div>
  )
}

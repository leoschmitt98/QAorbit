import { type ReactNode, useMemo, useState } from 'react'
import { Copy, Play, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { GlowButton } from '@/components/ui/glow-button'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { QA_ORBIT_INSTRUCTOR_GPT_URL } from '@/config/external-links'
import { runSecuritySmoke } from '@/services/security-smoke-api'
import type { SecuritySmokePayload, SecuritySmokeResult } from '@/types/technical-smoke'

const quickSteps = [
  { title: 'Defina a URL', description: 'Informe o alvo e o contexto do modulo para rodar a checagem passiva inicial.' },
  { title: 'Cole headers necessarios', description: 'Adicione apenas os headers essenciais, sem segredos que nao precisem entrar no teste.' },
  { title: 'Rode o baseline', description: 'O QA Orbit faz uma revisao leve de headers, body e sinais de exposicao indevida.' },
  { title: 'Leve os achados para a IA', description: 'Use o prompt e os findings para aprofundar a investigacao dentro do repositorio.' },
]

function Field({ label, children, description }: { label: string; children: ReactNode; description?: string }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {description ? <p className="text-xs text-muted">{description}</p> : null}
      {children}
    </label>
  )
}

function toneForSeverity(severity: 'low' | 'medium' | 'high') {
  if (severity === 'high') return 'danger'
  if (severity === 'medium') return 'warning'
  return 'neutral'
}

function getOverview(result: SecuritySmokeResult | null) {
  return (
    result?.overview || {
      topPriorities: [],
      likelyOwners: [],
      qaFriendlySummary:
        'Revise os achados abaixo. Esse resultado veio de uma execucao anterior e pode nao ter o resumo enriquecido mais recente.',
    }
  )
}

function getExecution(result: SecuritySmokeResult | null) {
  return (
    result?.execution || {
      mode: 'baseline-passivo' as const,
      durationMs: 0,
      requestCount: 0,
      checkedUrls: [],
    }
  )
}

function getFindingLayers(finding: SecuritySmokeResult['findings'][number]) {
  return Array.isArray(finding.likelyLayers) && finding.likelyLayers.length ? finding.likelyLayers : ['camada nao identificada']
}

function getFindingInvestigateFirst(finding: SecuritySmokeResult['findings'][number]) {
  return Array.isArray(finding.investigateFirst) && finding.investigateFirst.length
    ? finding.investigateFirst
    : ['Revise esse achado com apoio do backend, frontend e configuracao do ambiente.']
}

function getFindingImpact(finding: SecuritySmokeResult['findings'][number]) {
  return finding.impact || 'Esse achado indica uma oportunidade de endurecimento ou revisao tecnica.'
}

function getFindingQaExplanation(finding: SecuritySmokeResult['findings'][number]) {
  return finding.qaExplanation || 'Esse retorno veio de uma execucao anterior e ainda nao traz a explicacao enriquecida mais recente.'
}

function getFindingPriority(finding: SecuritySmokeResult['findings'][number]) {
  return finding.practicalPriority || (finding.severity === 'high' ? 'corrigir primeiro' : finding.severity === 'medium' ? 'recomendado' : 'monitorar')
}

function getFindingRiskType(finding: SecuritySmokeResult['findings'][number]) {
  return finding.riskType || 'hardening'
}

function buildFallbackPrompt(form: SecuritySmokePayload, result: SecuritySmokeResult | null) {
  if (!result) {
    return 'O prompt de seguranca aparece aqui depois da execucao.'
  }

  const topPriorities = getOverview(result).topPriorities
  const execution = getExecution(result)

  return [
    'Voce e um engenheiro senior revisando um Security Smoke inicial.',
    'Analise os achados abaixo e diga quais riscos parecem mais relevantes, onde procurar no codigo e quais proximos testes fariam sentido.',
    '',
    `Projeto: ${form.projectName || '-'}`,
    `Modulo: ${form.moduleName || '-'}`,
    `Ambiente: ${form.environment || '-'}`,
    `Nome da analise: ${form.name || '-'}`,
    `URL alvo: ${form.url || '-'}`,
    '',
    'Resumo rapido',
    `- Prioridades principais: ${topPriorities.join(', ') || '-'}`,
    `- Tempo do baseline: ${execution.durationMs} ms`,
    `- Requests realizadas: ${execution.requestCount}`,
    '',
    'Achados',
    result.findings.length
      ? result.findings
          .map((finding, index) => {
            const priority = getFindingPriority(finding)
            const riskType = getFindingRiskType(finding)
            const layers = getFindingLayers(finding)
            const investigateFirst = getFindingInvestigateFirst(finding)
            const impact = getFindingImpact(finding)
            const qaExplanation = getFindingQaExplanation(finding)

            return [
              `${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`,
              `   - Prioridade pratica: ${priority}`,
              `   - Tipo: ${riskType}`,
              `   - Evidencia: ${finding.evidence}`,
              `   - Impacto: ${impact}`,
              `   - Explicacao para QA: ${qaExplanation}`,
              `   - Camadas provaveis: ${layers.join(', ')}`,
              `   - Onde investigar primeiro: ${investigateFirst.join('; ')}`,
              `   - Recomendacao: ${finding.recommendation}`,
            ].join('\n')
          })
          .join('\n')
      : '- Nenhum achado relevante no baseline passivo.',
    '',
    'Snapshot da resposta',
    `- Status: ${result.snapshot.status}`,
    `- Headers principais: ${JSON.stringify(result.snapshot.headers, null, 2)}`,
    `- Preview do body: ${result.snapshot.bodyPreview || '-'}`,
    '',
    'Quero que voce:',
    '1. Diga quais achados merecem prioridade.',
    '2. Diga se o risco parece configuracao, frontend, backend, proxy ou infraestrutura.',
    '3. Sugira quais arquivos ou camadas revisar primeiro.',
    '4. Sugira proximos testes manuais ou automatizados de seguranca, sem ser destrutivo.',
    '5. Explique de forma didatica para um QA sem muita experiencia em seguranca.',
  ].join('\n')
}

export function SecuritySmokePage() {
  const [form, setForm] = useState<SecuritySmokePayload>({
    projectName: '',
    moduleName: '',
    environment: 'hml',
    name: 'Baseline inicial de seguranca',
    url: '',
    headers: '',
  })
  const [result, setResult] = useState<SecuritySmokeResult | null>(null)
  const [message, setMessage] = useState('Rode um baseline passivo para encontrar sinais iniciais de configuracao insegura, exposicao de erro e headers ausentes.')
  const [isRunning, setIsRunning] = useState(false)
  const [copyState, setCopyState] = useState<'prompt' | ''>('')
  const overview = useMemo(() => getOverview(result), [result])
  const execution = useMemo(() => getExecution(result), [result])
  const promptContent = useMemo(() => (result?.prompt && result.prompt.trim() ? result.prompt : buildFallbackPrompt(form, result)), [form, result])

  const executionIssues = useMemo(() => {
    const issues: string[] = []
    if (!form.url.trim()) issues.push('Informe a URL alvo.')
    if (!form.name.trim()) issues.push('Dê um nome para a analise.')
    if (!form.projectName.trim()) issues.push('Informe ao menos o projeto para contextualizar o smoke.')
    return issues
  }, [form])

  const currentStep = useMemo(() => {
    if (result) return 3
    if (form.url.trim()) return 1
    return 0
  }, [form.url, result])

  function update<K extends keyof SecuritySmokePayload>(key: K, value: SecuritySmokePayload[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function handleRun() {
    if (executionIssues.length) {
      setMessage(executionIssues[0])
      return
    }

    setIsRunning(true)
    setResult(null)
    setMessage('Executando Security Smoke...')

    try {
      const nextResult = await runSecuritySmoke(form)
      setResult(nextResult)
      setMessage('Security Smoke concluido. Revise os achados e a recomendacao de aprofundamento.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel executar o Security Smoke.')
    } finally {
      setIsRunning(false)
    }
  }

  async function handleCopyPrompt() {
    if (!promptContent || promptContent === 'O prompt de seguranca aparece aqui depois da execucao.') return
    await navigator.clipboard.writeText(promptContent)
    setCopyState('prompt')
    setMessage('Prompt de seguranca copiado.')
    window.setTimeout(() => setCopyState(''), 1800)
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Ensaios Tecnicos"
        title="Security Smoke"
        description="Rode uma checagem passiva inicial de seguranca para identificar sinais basicos de risco sem fazer varredura agressiva."
        action={
          <GlowButton onClick={() => window.open(QA_ORBIT_INSTRUCTOR_GPT_URL, '_blank', 'noopener,noreferrer')}>
            <Copy className="mr-2 h-4 w-4" />
            Abrir GPT
          </GlowButton>
        }
      />

      <QuickTutorial
        title="Como usar esta aba"
        description="Esse baseline e ideal para triagem inicial: ele aponta achados tecnicos e ajuda o QA a levar um contexto mais forte para investigacao de seguranca no codigo."
        steps={quickSteps}
        currentStep={currentStep}
      />

      <Card className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">{message}</Card>

      <section className="space-y-6">
        <Card className="space-y-5">
          <div>
            <p className="text-sm text-muted">Configuracao do baseline</p>
            <h2 className="font-display text-xl font-bold text-foreground">Alvo e contexto</h2>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Field label="Projeto">
              <Input value={form.projectName} onChange={(event) => update('projectName', event.target.value)} placeholder="Sheila" />
            </Field>
            <Field label="Modulo">
              <Input value={form.moduleName} onChange={(event) => update('moduleName', event.target.value)} placeholder="Painel admin / autenticacao" />
            </Field>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Field label="Ambiente">
              <Input value={form.environment} onChange={(event) => update('environment', event.target.value)} placeholder="hml" />
            </Field>
            <Field label="Nome da analise">
              <Input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Baseline inicial de seguranca" />
            </Field>
          </div>

          <Field label="URL alvo">
            <Input value={form.url} onChange={(event) => update('url', event.target.value)} placeholder="https://hml.exemplo.com.br/" />
          </Field>

          <Field label="Headers opcionais" description="Um por linha, no formato Header: valor. Use apenas o minimo necessario.">
            <textarea
              value={form.headers}
              onChange={(event) => update('headers', event.target.value)}
              className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
              placeholder={'Authorization: Bearer ...\nX-Workspace: hml'}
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
            Rodar Security Smoke
          </GlowButton>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <h2 className="font-display text-xl font-bold text-foreground">Achados</h2>
          </div>

          {result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">baseline passivo rapido</Badge>
                <Badge tone="neutral">{execution.durationMs} ms</Badge>
                <Badge tone="neutral">{execution.requestCount} requests</Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge tone="danger">{result.summary.high} alto</Badge>
                <Badge tone="warning">{result.summary.medium} medio</Badge>
                <Badge tone="neutral">{result.summary.low} baixo</Badge>
              </div>

              <div className="rounded-2xl border border-accent/20 bg-accent/5 p-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-accent" />
                  <p className="font-semibold text-foreground">Leitura rapida para QA</p>
                </div>
                <p className="mt-2 text-sm text-muted">{overview.qaFriendlySummary}</p>
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Corrigir primeiro</p>
                    <ul className="mt-2 space-y-1 text-sm text-foreground">
                      {(overview.topPriorities.length ? overview.topPriorities : ['Nenhuma prioridade forte identificada neste baseline.']).map((item) => (
                        <li key={item}>- {item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Camadas mais provaveis</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(overview.likelyOwners.length ? overview.likelyOwners : ['sem indicio forte']).map((item) => (
                        <Badge key={item} tone="neutral">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {result.findings.length ? (
                <div className="grid gap-4 2xl:grid-cols-2">
                  {result.findings.map((finding) => (
                    <div key={`${finding.severity}-${finding.title}`} className="rounded-2xl border border-border bg-black/20 p-4">
                      {(() => {
                        const priority = getFindingPriority(finding)
                        const riskType = getFindingRiskType(finding)
                        const layers = getFindingLayers(finding)
                        const investigateFirst = getFindingInvestigateFirst(finding)
                        const impact = getFindingImpact(finding)
                        const qaExplanation = getFindingQaExplanation(finding)

                        return (
                          <>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={toneForSeverity(finding.severity)}>{finding.severity}</Badge>
                              <Badge tone={priority === 'corrigir primeiro' ? 'danger' : priority === 'recomendado' ? 'warning' : 'neutral'}>
                                {priority}
                              </Badge>
                              <Badge tone="neutral">{riskType}</Badge>
                              <p className="font-semibold text-foreground">{finding.title}</p>
                            </div>
                            <p className="mt-2 text-sm text-muted">{finding.evidence}</p>
                            <div className="mt-3 space-y-3 text-sm">
                              <div>
                                <p className="font-semibold text-foreground">Por que isso importa</p>
                                <p className="text-muted">{impact}</p>
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">Explicacao para QA</p>
                                <p className="text-muted">{qaExplanation}</p>
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">Onde isso costuma morar</p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {layers.map((layer) => (
                                    <Badge key={layer} tone="neutral">
                                      {layer}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">O que revisar primeiro</p>
                                <ul className="mt-2 space-y-1 text-muted">
                                  {investigateFirst.map((item) => (
                                    <li key={item}>- {item}</li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">Recomendacao</p>
                                <p className="text-foreground">{finding.recommendation}</p>
                              </div>
                            </div>
                          </>
                        )
                      })()}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                  Nenhum achado relevante apareceu nesse baseline passivo.
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
              Os achados aparecem aqui depois da primeira execucao.
            </div>
          )}
        </Card>

        <div className="grid gap-6 xl:grid-cols-[0.9fr,1.1fr]">
          <Card className="space-y-4">
            {result ? (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                Esse resultado costuma voltar rapido mesmo. Esse scanner faz apenas checagens passivas de HTTP, headers, body inicial e alguns arquivos auxiliares, sem fuzzing nem varredura agressiva.
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {result?.warnings?.map((warning) => (
                <Badge key={warning} tone="warning">
                  {warning}
                </Badge>
              ))}
            </div>

            <pre className="max-h-[360px] overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {result ? JSON.stringify(result.snapshot, null, 2) : 'O snapshot da resposta aparece aqui depois da primeira execucao.'}
            </pre>

            {result ? (
              <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm">
                <p className="font-semibold text-foreground">URLs verificadas</p>
                <ul className="mt-2 space-y-1 text-muted">
                  {execution.checkedUrls.map((item) => (
                    <li key={item}>- {item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <div className="space-y-6">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-muted">Prompt gerado automaticamente</p>
                  <h2 className="font-display text-xl font-bold text-foreground">Analise para IA</h2>
                </div>
                <GlowButton
                  onClick={handleCopyPrompt}
                  disabled={!result || promptContent === 'O prompt de seguranca aparece aqui depois da execucao.'}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  {copyState === 'prompt' ? 'Copiado' : 'Copiar prompt'}
                </GlowButton>
              </div>

              <div className="max-h-[560px] overflow-auto rounded-3xl border border-border bg-black/20 p-5 whitespace-pre-wrap text-sm leading-7 text-foreground">
                {promptContent}
              </div>
            </Card>
          </div>
        </div>
      </section>
    </div>
  )
}

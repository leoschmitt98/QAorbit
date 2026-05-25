import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, FileSearch, RefreshCcw } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { GlowButton } from '@/components/ui/glow-button'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { QA_ORBIT_INSTRUCTOR_GPT_URL } from '@/config/external-links'
import { useBugQuery } from '@/services/bug-api'

const STORAGE_KEY = 'qa-orbit:bug-investigation-draft'

const quickSteps = [
  {
    title: 'Contexto do bug',
    description: 'Informe o bug, o modulo, o ambiente e o comportamento esperado para dar base funcional a investigacao.',
  },
  {
    title: 'Cole a evidencia tecnica',
    description: 'Adicione console error, network, payload, preview/response e qualquer stack trace ou log vindo do DevTools.',
  },
  {
    title: 'Refine a hipotese',
    description: 'Marque a camada suspeita, endpoints, changelog do dev e arquivos possivelmente afetados para guiar a IA.',
  },
  {
    title: 'Leve para a IA',
    description: 'Copie o prompt pronto e cole no agente dentro do repositorio para buscar a possivel fonte do erro.',
  },
]

type InvestigationLayer = 'frontend' | 'backend' | 'api' | 'database' | 'integration' | 'unknown'

interface InvestigationDraft {
  linkedBugId: string
  title: string
  projectName: string
  moduleName: string
  submoduleName: string
  screenName: string
  environment: string
  version: string
  expectedBehavior: string
  currentBehavior: string
  impact: string
  reproductionSteps: string
  consoleError: string
  devtoolsError: string
  requestMethod: string
  requestUrl: string
  statusCode: string
  requestPayload: string
  responsePreview: string
  responseHeaders: string
  stackTrace: string
  extraLogs: string
  developerChangelog: string
  suspectedFiles: string
  suspectedLayer: InvestigationLayer
  hypothesis: string
}

const emptyDraft: InvestigationDraft = {
  linkedBugId: '',
  title: '',
  projectName: '',
  moduleName: '',
  submoduleName: '',
  screenName: '',
  environment: '',
  version: '',
  expectedBehavior: '',
  currentBehavior: '',
  impact: '',
  reproductionSteps: '',
  consoleError: '',
  devtoolsError: '',
  requestMethod: '',
  requestUrl: '',
  statusCode: '',
  requestPayload: '',
  responsePreview: '',
  responseHeaders: '',
  stackTrace: '',
  extraLogs: '',
  developerChangelog: '',
  suspectedFiles: '',
  suspectedLayer: 'unknown',
  hypothesis: '',
}

function normalizeText(value: string) {
  return String(value || '').trim()
}

function maskSecrets(value: string) {
  return String(value || '')
    .replace(/([?&](?:token|access_token|auth|authorization|password|senha)=)[^&\s]+/gi, '$1[masked]')
    .replace(/((?:password|senha|token|authorization|cookie)\s*[:=]\s*)(.+)/gi, '$1[masked]')
    .replace(/Bearer\s+[A-Za-z0-9\-_.=+/]+/gi, 'Bearer [masked]')
}

function sanitizeUrl(value: string) {
  const raw = normalizeText(value)
  if (!raw) return ''

  try {
    const parsed = new URL(raw)
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return maskSecrets(raw).replace(/([?&](?:token|access_token|auth|authorization|password|senha)=)[^&\s]+/gi, '$1[masked]')
  }
}

function formatLayerLabel(layer: InvestigationLayer) {
  const labels: Record<InvestigationLayer, string> = {
    frontend: 'Frontend / UI',
    backend: 'Backend / regra de negocio',
    api: 'API / contrato',
    database: 'Banco / persistencia',
    integration: 'Integracao / terceiro',
    unknown: 'Ainda nao sei',
  }

  return labels[layer]
}

function buildPrompt(draft: InvestigationDraft) {
  const requestUrl = sanitizeUrl(draft.requestUrl)
  const consoleError = maskSecrets(draft.consoleError)
  const devtoolsError = maskSecrets(draft.devtoolsError)
  const requestPayload = maskSecrets(draft.requestPayload)
  const responsePreview = maskSecrets(draft.responsePreview)
  const responseHeaders = maskSecrets(draft.responseHeaders)
  const stackTrace = maskSecrets(draft.stackTrace)
  const extraLogs = maskSecrets(draft.extraLogs)
  const changelog = maskSecrets(draft.developerChangelog)

  return [
    'Voce e um engenheiro senior investigando a possivel fonte de um bug no repositorio.',
    'Quero que voce analise o contexto abaixo, procure a origem provavel do erro no codigo e sugira por onde comecar a investigacao.',
    '',
    'Objetivo da resposta:',
    '1. Identificar a camada mais provavel do problema.',
    '2. Listar arquivos, modulos, controllers, services, hooks, componentes ou validacoes que merecem revisao.',
    '3. Explicar a hipotese principal da causa raiz.',
    '4. Sugerir checks tecnicos para confirmar a causa.',
    '5. Se fizer sentido, propor um patch inicial ou caminho de correcao.',
    '6. Nao pedir senhas reais e nao hardcode credenciais.',
    '',
    'Contexto funcional',
    `- Bug / titulo: ${normalizeText(draft.title) || '-'}`,
    `- ID do bug: ${normalizeText(draft.linkedBugId) || '-'}`,
    `- Projeto: ${normalizeText(draft.projectName) || '-'}`,
    `- Modulo: ${normalizeText(draft.moduleName) || '-'}`,
    `- Submodulo / tela: ${normalizeText(draft.submoduleName || draft.screenName) || '-'}`,
    `- Ambiente: ${normalizeText(draft.environment) || '-'}`,
    `- Versao / release: ${normalizeText(draft.version) || '-'}`,
    `- Impacto: ${normalizeText(draft.impact) || '-'}`,
    '',
    'Comportamento',
    `- Esperado: ${normalizeText(draft.expectedBehavior) || '-'}`,
    `- Atual / obtido: ${normalizeText(draft.currentBehavior) || '-'}`,
    `- Passos de reproducao: ${normalizeText(draft.reproductionSteps) || '-'}`,
    '',
    'Hipotese inicial do QA',
    `- Camada suspeita: ${formatLayerLabel(draft.suspectedLayer)}`,
    `- Hipotese: ${normalizeText(draft.hypothesis) || '-'}`,
    `- Arquivos suspeitos: ${normalizeText(draft.suspectedFiles) || '-'}`,
    `- Changelog do dev: ${normalizeText(changelog) || '-'}`,
    '',
    'DevTools / evidencias tecnicas',
    `- Console error: ${normalizeText(consoleError) || '-'}`,
    `- Erro adicional do DevTools: ${normalizeText(devtoolsError) || '-'}`,
    `- Metodo HTTP: ${normalizeText(draft.requestMethod) || '-'}`,
    `- Endpoint: ${requestUrl || '-'}`,
    `- Status HTTP: ${normalizeText(draft.statusCode) || '-'}`,
    `- Request payload: ${normalizeText(requestPayload) || '-'}`,
    `- Response preview/body: ${normalizeText(responsePreview) || '-'}`,
    `- Headers relevantes: ${normalizeText(responseHeaders) || '-'}`,
    `- Stack trace: ${normalizeText(stackTrace) || '-'}`,
    `- Logs extras: ${normalizeText(extraLogs) || '-'}`,
    '',
    'Entrega esperada',
    '- Diga qual e a causa mais provavel.',
    '- Aponte os arquivos ou pontos do codigo para abrir primeiro.',
    '- Diga se isso parece bug de frontend, backend, contrato de API, validacao, dado de teste ou regra de negocio.',
    '- Se houver mais de uma hipotese, ordene por probabilidade.',
    '- Se possivel, sugira buscas no repositorio por nomes de campos, endpoints, mensagens e payload.',
  ].join('\n')
}

function Field({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: ReactNode
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {description ? <p className="text-xs text-muted">{description}</p> : null}
      {children}
    </label>
  )
}

export function BugInvestigationPage() {
  const [searchParams] = useSearchParams()
  const queryBugId = searchParams.get('bugId')?.trim() || ''
  const bugQuery = useBugQuery(queryBugId || undefined)
  const [draft, setDraft] = useState<InvestigationDraft>(emptyDraft)
  const [message, setMessage] = useState('Preencha o contexto tecnico do bug para montar um prompt investigativo mais forte para a IA.')
  const [copyState, setCopyState] = useState<'prompt' | ''>('')

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as InvestigationDraft
      setDraft((current) => ({ ...current, ...parsed }))
    } catch {
      // noop
    }
  }, [])

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  }, [draft])

  useEffect(() => {
    if (!bugQuery.data?.bug) return

    const bug = bugQuery.data.bug
    const snapshot = bug.ticketSnapshot

    setDraft((current) => ({
      ...current,
      linkedBugId: bug.id || current.linkedBugId,
      title: bug.title || current.title,
      projectName: snapshot.projectName || snapshot.projectId || current.projectName,
      moduleName: snapshot.moduleName || snapshot.moduleId || current.moduleName,
      submoduleName: current.submoduleName,
      screenName: current.screenName,
      environment: snapshot.environment || current.environment,
      version: snapshot.version || current.version,
      expectedBehavior: bug.expectedBehavior || current.expectedBehavior,
      currentBehavior: bug.obtainedBehavior || current.currentBehavior,
      reproductionSteps:
        bug.reproductionSteps?.map((step) => `${step.order}. ${step.description}`).join('\n') || current.reproductionSteps,
      developerChangelog: snapshot.developerChangelog || current.developerChangelog,
      hypothesis: current.hypothesis,
    }))
    setMessage(`Contexto do bug ${bug.id} carregado. Agora complemente os logs do DevTools e gere o prompt de investigacao.`)
  }, [bugQuery.data])

  const prompt = useMemo(() => buildPrompt(draft), [draft])

  const completionScore = useMemo(() => {
    const fields = [
      draft.title,
      draft.projectName,
      draft.moduleName,
      draft.expectedBehavior,
      draft.currentBehavior,
      draft.reproductionSteps,
      draft.consoleError || draft.devtoolsError || draft.responsePreview,
    ]

    const filled = fields.filter((value) => normalizeText(String(value))).length
    return Math.round((filled / fields.length) * 100)
  }, [draft])

  function updateDraft<K extends keyof InvestigationDraft>(key: K, value: InvestigationDraft[K]) {
    setDraft((current) => ({
      ...current,
      [key]: value,
    }))
  }

  async function handleCopyPrompt() {
    await navigator.clipboard.writeText(prompt)
    setCopyState('prompt')
    setMessage('Prompt de investigacao copiado. Agora voce pode colar no agente dentro do repositorio.')
    window.setTimeout(() => setCopyState(''), 1800)
  }

  function handleResetDraft() {
    setDraft(emptyDraft)
    window.localStorage.removeItem(STORAGE_KEY)
    setMessage('Rascunho limpo. Voce pode montar uma nova investigacao do zero.')
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Investigacao Tecnica"
        title="Investigacao de bug no repositorio"
        description="Monte um contexto tecnico forte com comportamento, DevTools, payload e logs para a IA buscar a possivel fonte do problema dentro do codigo."
        action={
          <div className="flex flex-wrap gap-3">
            <GlowButton onClick={() => window.open(QA_ORBIT_INSTRUCTOR_GPT_URL, '_blank', 'noopener,noreferrer')}>
              <ExternalLink className="mr-2 h-4 w-4" />
              Abrir no GPT
            </GlowButton>
            <GlowButton onClick={handleResetDraft}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              Limpar rascunho
            </GlowButton>
          </div>
        }
      />

      <QuickTutorial
        title="Como usar esta aba"
        description="Esse fluxo ajuda o QA a sair do bug funcional para uma investigacao tecnica mais guiada, levando contexto forte para o agente que vai analisar o repositorio."
        steps={quickSteps}
        currentStep={completionScore >= 85 ? 3 : completionScore >= 55 ? 2 : completionScore >= 25 ? 1 : 0}
        totalStepsLabel={`${completionScore}% do contexto preenchido`}
      />

      <Card className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
        {message}
      </Card>

      <section className="grid gap-6 xl:grid-cols-[1.05fr,0.95fr]">
        <div className="space-y-6">
          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Contexto funcional</p>
              <h2 className="font-display text-xl font-bold text-foreground">O que o QA sabe sobre o bug</h2>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="ID do bug">
                <Input value={draft.linkedBugId} onChange={(event) => updateDraft('linkedBugId', event.target.value)} placeholder="BUG-0001" />
              </Field>
              <Field label="Ambiente">
                <Input value={draft.environment} onChange={(event) => updateDraft('environment', event.target.value)} placeholder="hml / prod / local" />
              </Field>
            </div>

            <Field label="Titulo do bug">
              <Input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} placeholder="Ex.: Agendamento confirma com data incorreta" />
            </Field>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="Projeto">
                <Input value={draft.projectName} onChange={(event) => updateDraft('projectName', event.target.value)} placeholder="Sheila" />
              </Field>
              <Field label="Modulo">
                <Input value={draft.moduleName} onChange={(event) => updateDraft('moduleName', event.target.value)} placeholder="Painel admin" />
              </Field>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="Submodulo">
                <Input value={draft.submoduleName} onChange={(event) => updateDraft('submoduleName', event.target.value)} placeholder="Agendamento" />
              </Field>
              <Field label="Tela / fluxo">
                <Input value={draft.screenName} onChange={(event) => updateDraft('screenName', event.target.value)} placeholder="Tela de confirmacao / wizard" />
              </Field>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Field label="Versao / release">
                <Input value={draft.version} onChange={(event) => updateDraft('version', event.target.value)} placeholder="2026.05.04-hotfix.1" />
              </Field>
              <Field label="Impacto">
                <Input value={draft.impact} onChange={(event) => updateDraft('impact', event.target.value)} placeholder="Impede agendamento / dados incorretos / afeta faturamento" />
              </Field>
            </div>

            <Field label="Comportamento esperado">
              <textarea
                value={draft.expectedBehavior}
                onChange={(event) => updateDraft('expectedBehavior', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Descreva o que o sistema deveria fazer."
              />
            </Field>

            <Field label="Comportamento atual">
              <textarea
                value={draft.currentBehavior}
                onChange={(event) => updateDraft('currentBehavior', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Descreva o que esta acontecendo de fato."
              />
            </Field>

            <Field label="Passos para reproduzir">
              <textarea
                value={draft.reproductionSteps}
                onChange={(event) => updateDraft('reproductionSteps', event.target.value)}
                className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder={'1. Abrir tela...\n2. Preencher campo...\n3. Salvar...'}
              />
            </Field>
          </Card>

          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">DevTools e logs</p>
              <h2 className="font-display text-xl font-bold text-foreground">Evidencia tecnica para achar a fonte</h2>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Field label="Metodo HTTP">
                <Input value={draft.requestMethod} onChange={(event) => updateDraft('requestMethod', event.target.value)} placeholder="GET / POST / PUT" />
              </Field>
              <Field label="Status HTTP">
                <Input value={draft.statusCode} onChange={(event) => updateDraft('statusCode', event.target.value)} placeholder="200 / 400 / 500" />
              </Field>
              <Field label="Camada suspeita">
                <select
                  value={draft.suspectedLayer}
                  onChange={(event) => updateDraft('suspectedLayer', event.target.value as InvestigationLayer)}
                  className="h-12 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40"
                >
                  <option value="unknown">Ainda nao sei</option>
                  <option value="frontend">Frontend / UI</option>
                  <option value="backend">Backend / regra de negocio</option>
                  <option value="api">API / contrato</option>
                  <option value="database">Banco / persistencia</option>
                  <option value="integration">Integracao / terceiro</option>
                </select>
              </Field>
            </div>

            <Field label="Endpoint / URL da request" description="Pode colar a URL completa. O prompt vai mascarar query strings sensiveis.">
              <Input value={draft.requestUrl} onChange={(event) => updateDraft('requestUrl', event.target.value)} placeholder="https://api.exemplo.com.br/agendamentos?token=..." />
            </Field>

            <Field label="Erro do console">
              <textarea
                value={draft.consoleError}
                onChange={(event) => updateDraft('consoleError', event.target.value)}
                className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Cole aqui o console error principal."
              />
            </Field>

            <Field label="Erros adicionais do DevTools">
              <textarea
                value={draft.devtoolsError}
                onChange={(event) => updateDraft('devtoolsError', event.target.value)}
                className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Network error, warning de CORS, erro de hydration, mensagem da aba Network, etc."
              />
            </Field>

            <Field label="Request payload">
              <textarea
                value={draft.requestPayload}
                onChange={(event) => updateDraft('requestPayload', event.target.value)}
                className="min-h-[140px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder='{"clienteId": 1, "data": "..."}'
              />
            </Field>

            <Field label="Response preview / body">
              <textarea
                value={draft.responsePreview}
                onChange={(event) => updateDraft('responsePreview', event.target.value)}
                className="min-h-[160px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder='{"message": "...", "errors": [...]}'
              />
            </Field>

            <Field label="Headers relevantes">
              <textarea
                value={draft.responseHeaders}
                onChange={(event) => updateDraft('responseHeaders', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="content-type, x-request-id, correlation-id, etc."
              />
            </Field>

            <Field label="Stack trace">
              <textarea
                value={draft.stackTrace}
                onChange={(event) => updateDraft('stackTrace', event.target.value)}
                className="min-h-[140px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Cole stack trace do browser, backend ou observability."
              />
            </Field>

            <Field label="Logs extras">
              <textarea
                value={draft.extraLogs}
                onChange={(event) => updateDraft('extraLogs', event.target.value)}
                className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Logs do servidor, console do browser, observacoes do QA, etc."
              />
            </Field>
          </Card>

          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Hipotese do QA</p>
              <h2 className="font-display text-xl font-bold text-foreground">Aonde vale procurar primeiro</h2>
            </div>

            <Field label="Changelog do dev">
              <textarea
                value={draft.developerChangelog}
                onChange={(event) => updateDraft('developerChangelog', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Arquivos, PR, branch, hotfix ou artefatos alterados pelo dev."
              />
            </Field>

            <Field label="Arquivos / pastas suspeitos">
              <textarea
                value={draft.suspectedFiles}
                onChange={(event) => updateDraft('suspectedFiles', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-foreground outline-none focus:border-accent/40"
                placeholder={'src/modules/agendamento/... \nbackend/src/routes/...'}
              />
            </Field>

            <Field label="Hipotese inicial">
              <textarea
                value={draft.hypothesis}
                onChange={(event) => updateDraft('hypothesis', event.target.value)}
                className="min-h-[120px] w-full rounded-2xl border border-border bg-black/20 p-4 text-sm text-foreground outline-none focus:border-accent/40"
                placeholder="Ex.: parece bug de mapeamento entre payload do frontend e validacao do backend."
              />
            </Field>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Resumo operacional</p>
              <h2 className="font-display text-xl font-bold text-foreground">Forca do contexto</h2>
            </div>

            <div className="rounded-3xl border border-accent/20 bg-accent/8 p-5">
              <p className="text-sm text-muted">Completude atual</p>
              <p className="mt-2 font-display text-4xl font-bold text-foreground">{completionScore}%</p>
              <p className="mt-3 text-sm text-muted">
                Quanto mais completo estiver o contexto funcional, o DevTools e a hipotese tecnica, maior a chance da IA apontar a fonte certa do problema no codigo.
              </p>
            </div>

            <div className="rounded-3xl border border-border bg-black/20 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-muted">Por que este prompt tende a responder melhor</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  'Contexto funcional + tecnico',
                  'Logs e payload organizados',
                  'Hipotese inicial do QA',
                  'Mascaramento de secrets',
                  'Foco em causa raiz no repositorio',
                ].map((note) => (
                  <span key={note} className="rounded-full border border-border bg-white/[0.03] px-3 py-1 text-xs font-medium text-muted">
                    {note}
                  </span>
                ))}
              </div>
            </div>

            {queryBugId ? (
              <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
                <p className="font-semibold text-foreground">Bug vinculado pela URL</p>
                <p className="mt-2">{queryBugId}</p>
                {bugQuery.isLoading ? <p className="mt-2">Carregando contexto do bug...</p> : null}
                {bugQuery.error ? <p className="mt-2 text-rose-200">{bugQuery.error instanceof Error ? bugQuery.error.message : 'Nao foi possivel carregar o bug.'}</p> : null}
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm text-muted">Prompt gerado automaticamente</p>
                <h2 className="font-display text-xl font-bold text-foreground">Investigacao guiada para IA</h2>
              </div>
              <div className="flex gap-3">
                <GlowButton onClick={handleCopyPrompt}>
                  <Copy className="mr-2 h-4 w-4" />
                  {copyState === 'prompt' ? 'Copiado' : 'Copiar prompt'}
                </GlowButton>
                <GlowButton onClick={() => window.open(QA_ORBIT_INSTRUCTOR_GPT_URL, '_blank', 'noopener,noreferrer')}>
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Abrir no GPT
                </GlowButton>
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-black/20 p-5 text-sm leading-7 text-foreground whitespace-pre-wrap">
              {prompt}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <FileSearch className="h-4 w-4 text-accent" />
              <h2 className="font-display text-xl font-bold text-foreground">Como usar no repositorio</h2>
            </div>
            <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
              <p>1. Gere o prompt com o maximo de contexto tecnico confiavel.</p>
              <p className="mt-2">2. Abra o agente ou IA dentro do repositorio do sistema.</p>
              <p className="mt-2">3. Cole o prompt completo e peca para a IA procurar a possivel fonte do erro no codigo.</p>
              <p className="mt-2">4. Se a resposta trouxer arquivos suspeitos, volte aqui e complemente a hipotese para uma segunda rodada mais precisa.</p>
            </div>
          </Card>
        </div>
      </section>
    </div>
  )
}

import type { ChangeEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Code2,
  FileUp,
  FolderTree,
  LifeBuoy,
  PlaySquare,
  Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { consumeQaRunnerFailureHandoff } from '@/services/automation-handoff'
import {
  CYPRESS_BUILDER_EXAMPLE_BLUEPRINT,
  generateCypressFailureContext,
  previewCypressBuilder,
  saveAutomationSuiteToWorkspace,
  scaffoldAutomationWorkspace,
} from '@/services/cypress-builder-api'
import { saveQaRunnerWorkspace } from '@/services/qa-runner-api'
import { useProjectScope } from '@/hooks/use-project-scope'
import { cn } from '@/utils/cn'
import type {
  AutomationFramework,
  AutomationLanguage,
  AutomationPattern,
  AutomationTestType,
  AutomationWorkspaceStructureResponse,
  CypressBuilderFailureContextResponse,
  CypressBuilderPreviewResponse,
  CypressBuilderSpecMode,
} from '@/types/cypress-builder'

function slugify(value: string, fallback: string) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return normalized || fallback
}

function buildDefaultNames(source: unknown) {
  const candidate = source as {
    name?: string
    flowName?: string
  }
  const slug = slugify(candidate?.name || candidate?.flowName || 'qa-orbit-blueprint', 'qa-orbit-blueprint')

  return {
    suiteName: slug.replace(/-/g, ' '),
    fixtureFileName: `${slug}.json`,
    specFileName: `${slug}.cy.js`,
  }
}

function inferWorkspaceNames(source: unknown) {
  const candidate = source as {
    name?: string
    flowName?: string
    module?: string
    environment?: string
    project?: {
      name?: string
    }
  }
  const suite = buildDefaultNames(source)
  const projectName = candidate?.project?.name || 'projeto-automacao'
  const suiteSlug = slugify(candidate?.name || candidate?.flowName || '', '')
  const inferredModule = suiteSlug.includes('login') ? 'login' : candidate?.module || 'fluxos'

  return {
    ...suite,
    projectName: slugify(projectName, 'projeto-automacao'),
    moduleName: slugify(inferredModule, 'fluxos'),
    submoduleName: suiteSlug.includes('login') ? '' : slugify(candidate?.name || candidate?.flowName || 'suite', 'suite'),
  }
}

function normalizePathPreview(value: string) {
  return String(value || '').replace(/[\\/]+/g, '\\').replace(/\\$/, '')
}

function joinPreviewPath(...parts: string[]) {
  return parts
    .map((part) => normalizePathPreview(part))
    .filter(Boolean)
    .join('\\')
}

function posixPath(...parts: string[]) {
  return parts
    .map((part) => String(part || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
}

const quickSteps = [
  {
    title: '1. Receba o JSON refinado',
    description: 'Importe o blueprint aprovado na etapa anterior.',
  },
  {
    title: '2. Gere a automacao',
    description: 'Escolha o framework e gere spec, fixture e caminhos sugeridos.',
  },
  {
    title: '3. Refine e salve',
    description: 'Revise avisos, use refinamento assistido quando preciso e salve a suite no workspace.',
  },
  {
    title: '4. Envie ao Runner',
    description: 'Abra o QA Runner para executar a suite registrada.',
  },
]
const QA_ORBIT_AUTOMATION_AGENT_URL = 'https://chatgpt.com/g/g-6a500b3c6e9c8191a2f5cb8f750e99d1-qa-orbit-automation-engineer'

function selectClassName() {
  return 'h-10 w-full rounded-2xl border border-border bg-black/20 px-3 text-sm font-semibold text-foreground outline-none focus:border-accent/40'
}

export function CypressBuilderPage() {
  const navigate = useNavigate()
  const { selectedProjectId } = useProjectScope()
  const [rawBlueprint, setRawBlueprint] = useState('')
  const [testType, setTestType] = useState<AutomationTestType>('web-e2e')
  const [framework, setFramework] = useState<AutomationFramework>('cypress')
  const [language, setLanguage] = useState<AutomationLanguage>('javascript')
  const [pattern, setPattern] = useState<AutomationPattern>('simple')
  const [baseUrl, setBaseUrl] = useState('')
  const [requiresLogin, setRequiresLogin] = useState(false)
  const [authenticatedStartPath, setAuthenticatedStartPath] = useState('/Dashboard/Index')
  const [suiteName, setSuiteName] = useState('login admin')
  const [fixtureFileName, setFixtureFileName] = useState('login-admin.json')
  const [specFileName, setSpecFileName] = useState('login-admin.cy.js')
  const [specMode, setSpecMode] = useState<CypressBuilderSpecMode>('runner_based')
  const [preview, setPreview] = useState<CypressBuilderPreviewResponse | null>(null)
  const [failureContext, setFailureContext] = useState<CypressBuilderFailureContextResponse | null>(null)
  const [message, setMessage] = useState('Cole um blueprint JSON valido ou importe um arquivo para gerar codigo no Automation Builder.')
  const [error, setError] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isGeneratingFailureContext, setIsGeneratingFailureContext] = useState(false)
  const [copyState, setCopyState] = useState<'fixture' | 'spec' | 'context' | 'agent' | ''>('')
  const [failureSpecPath, setFailureSpecPath] = useState('')
  const [failureBaseUrl, setFailureBaseUrl] = useState('')
  const [failureExitCode, setFailureExitCode] = useState('1')
  const [failureDurationMs, setFailureDurationMs] = useState('12345')
  const [failureStdout, setFailureStdout] = useState('')
  const [failureStderr, setFailureStderr] = useState('')
  const [showFailureHelp, setShowFailureHelp] = useState(false)
  const [runSpecPath, setRunSpecPath] = useState('')
  const [workspaceRoot, setWorkspaceRoot] = useState('')
  const [automationProjectName, setAutomationProjectName] = useState('projeto-automacao')
  const [automationModuleName, setAutomationModuleName] = useState('fluxos')
  const [automationSubmoduleName, setAutomationSubmoduleName] = useState('suite')
  const [workspaceStructure, setWorkspaceStructure] = useState<AutomationWorkspaceStructureResponse | null>(null)
  const [isScaffoldingWorkspace, setIsScaffoldingWorkspace] = useState(false)
  const [isSavingSuite, setIsSavingSuite] = useState(false)
  const [savedSuiteFiles, setSavedSuiteFiles] = useState<string[]>([])
  const [refinedSpecCode, setRefinedSpecCode] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const parsedBlueprint = useMemo(() => {
    if (!rawBlueprint.trim()) return null

    try {
      return JSON.parse(rawBlueprint)
    } catch {
      return null
    }
  }, [rawBlueprint])

  const summary = useMemo(() => {
    if (!preview?.blueprint) return null

    return {
      name: preview.blueprint.name || 'Blueprint sem nome',
      project: preview.blueprint.project?.name || 'Projeto nao informado',
      stepsCount: Array.isArray(preview.blueprint.steps) ? preview.blueprint.steps.length : 0,
      environment: preview.blueprint.environment || 'Nao informado',
    }
  }, [preview])

  const projectWorkspacePreview = useMemo(
    () => joinPreviewPath(workspaceRoot || '.\\automation-workspaces', automationProjectName),
    [automationProjectName, workspaceRoot],
  )
  const specPathPreview = useMemo(
    () => posixPath('cypress', 'e2e', automationModuleName, automationSubmoduleName, specFileName),
    [automationModuleName, automationSubmoduleName, specFileName],
  )
  const fixturePathPreview = useMemo(
    () => posixPath('cypress', 'fixtures', 'qa-orbit', automationModuleName, automationSubmoduleName, fixtureFileName),
    [automationModuleName, automationSubmoduleName, fixtureFileName],
  )
  const effectiveSpecCode = refinedSpecCode.trim() || preview?.specCode || ''
  const isUsingRefinedSpec = Boolean(refinedSpecCode.trim())

  const currentStepIndex = useMemo(() => {
    if (workspaceStructure) return 2
    if (preview) return 1
    return 0
  }, [preview, workspaceStructure])

  const primaryHint = preview
    ? workspaceStructure
      ? 'Workspace estruturado. Salve os arquivos gerados e execute a suite pelo QA Runner.'
      : 'Codigo pronto. Agora estruture o workspace ou copie os arquivos gerados.'
    : parsedBlueprint
      ? 'JSON reconhecido. Escolha o framework e clique em Gerar codigo.'
      : 'Comece importando o arquivo JSON exportado pelo Smart Recorder.'

  useEffect(() => {
    const handoff = consumeQaRunnerFailureHandoff()
    if (!handoff) return

    setFramework(handoff.framework)
    setSuiteName(handoff.suiteName || handoff.runResult.spec || 'Suite Cypress')
    setRunSpecPath(handoff.suiteSpec || handoff.runResult.spec || '')
    setFailureSpecPath(handoff.suiteSpec || handoff.runResult.spec || '')
    setFailureBaseUrl(handoff.baseUrl || '')
    setFailureExitCode(String(handoff.runResult.exitCode || 0))
    setFailureDurationMs(String(handoff.runResult.durationMs || 0))
    setFailureStdout(handoff.runResult.stdout || '')
    setFailureStderr([handoff.runResult.stderr, handoff.runResult.error].filter(Boolean).join('\n'))
    setShowFailureHelp(true)
    setMessage(
      'Falha recebida do QA Runner. Carregue ou valide o blueprint correspondente e depois gere o contexto de correcao.',
    )
  }, [])

  function buildAgentRefinementPrompt() {
    const blueprintText = parsedBlueprint ? JSON.stringify(parsedBlueprint, null, 2) : rawBlueprint.trim()
    const generatedCode = preview?.specCode?.trim()

    return [
      'Voce e um especialista em automacao de testes trabalhando com QA Orbit Automation.',
      '',
      'Objetivo:',
      '- Revisar o blueprint abaixo e melhorar a automacao gerada.',
      '- Manter dados sensiveis parametrizados com placeholders como {{email}}, {{password}}.',
      '- Para Cypress 15+, preferir cy.env() para valores parametrizados.',
      '- Usar cy.get() para seletores CSS fortes.',
      '- Usar cy.contains(selector, text) para texto visivel.',
      '- Evitar seletores frageis como nth-child, classes visuais e caminhos longos.',
      '- Sugerir data-testid quando o seletor estiver medio/fraco.',
      '',
      'Configuracao desejada:',
      `- Framework: ${framework}`,
      `- Linguagem: ${language}`,
      `- Padrao: ${pattern}`,
      `- Suite: ${suiteName}`,
      `- Spec: ${specFileName}`,
      `- Fixture: ${fixtureFileName}`,
      `- Base URL: ${baseUrl || 'nao informada'}`,
      `- Requer login: ${requiresLogin ? 'sim, usar cy.login() no beforeEach' : 'nao'}`,
      requiresLogin ? `- Tela inicial apos login: ${authenticatedStartPath || '/Dashboard/Index'}` : '',
      '',
      'Blueprint refinado:',
      '```json',
      blueprintText || '{}',
      '```',
      '',
      generatedCode
        ? [
            'Codigo gerado pelo QA Orbit:',
            '```js',
            generatedCode,
            '```',
            '',
          ].join('\n')
        : 'Codigo ainda nao gerado. Gere uma proposta Cypress completa a partir do blueprint.',
      'Retorne:',
      '- codigo Cypress final recomendado',
      '- melhorias sugeridas nos seletores',
      '- variaveis obrigatorias para preencher no QA Runner',
    ].join('\n')
  }

  async function handleCopy(kind: 'fixture' | 'spec' | 'context' | 'agent', content: string) {
    if (!content) return

    await navigator.clipboard.writeText(content)
    setCopyState(kind)
    setTimeout(() => setCopyState(''), 1800)
  }

  function applyDefaultNames(source: unknown) {
    const defaults = inferWorkspaceNames(source)
    setSuiteName(defaults.suiteName)
    setFixtureFileName(defaults.fixtureFileName)
    setSpecFileName(defaults.specFileName)
    setAutomationProjectName(defaults.projectName)
    setAutomationModuleName(defaults.moduleName)
    setAutomationSubmoduleName(defaults.submoduleName)
  }

  function handleLoadExample() {
    const nextValue = JSON.stringify(CYPRESS_BUILDER_EXAMPLE_BLUEPRINT, null, 2)
    setRawBlueprint(nextValue)
    applyDefaultNames(CYPRESS_BUILDER_EXAMPLE_BLUEPRINT)
    setFramework('cypress')
    setLanguage('javascript')
    setPattern('simple')
    setBaseUrl(CYPRESS_BUILDER_EXAMPLE_BLUEPRINT.startUrl || '')
    setPreview(null)
    setFailureContext(null)
    setFailureSpecPath('cypress/e2e/qa-orbit/login-admin.cy.js')
    setFailureBaseUrl('https://hml.exemplo.com.br/login?redirect=/admin#topo')
    setFailureExitCode('1')
    setFailureDurationMs('18765')
    setFailureStdout(
      "CypressError: Timed out retrying after 10000ms: Expected to find element: `input[type='password']`, but never found it.",
    )
    setFailureStderr(
      "AssertionError: expected '<body>' to contain 'Admin'\npassword=123456 token=abc123",
    )
    setError('')
    setMessage('Exemplo carregado. Agora voce pode validar o blueprint e revisar os previews.')
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    const content = await file.text()
    setRawBlueprint(content)

    try {
      const parsed = JSON.parse(content)
      applyDefaultNames(parsed)
      setBaseUrl(String(parsed.baseUrl || parsed.startUrl || ''))
      setMessage(`Arquivo ${file.name} importado. Revise o JSON e clique em validar blueprint.`)
      setError('')
    } catch {
      setError('O arquivo foi importado, mas o conteudo nao e um JSON valido.')
      setMessage('Corrija o JSON antes de gerar os previews.')
    } finally {
      setPreview(null)
      event.target.value = ''
    }
  }

  async function handleValidateBlueprint() {
    if (!rawBlueprint.trim()) {
      setError('Cole ou importe um blueprint JSON antes de validar.')
      setPreview(null)
      return
    }

    let blueprint: unknown
    try {
      blueprint = JSON.parse(rawBlueprint)
    } catch {
      setError('O conteudo informado nao e um JSON valido.')
      setPreview(null)
      return
    }

    setIsGenerating(true)
    setError('')

    try {
      const response = await previewCypressBuilder({
        blueprint,
        options: {
          suiteName,
          fixtureFileName,
          specFileName,
          specMode,
          moduleName: automationModuleName,
          submoduleName: automationSubmoduleName,
          framework,
          type: testType,
          language,
          pattern,
          baseUrl,
          specName: specFileName,
          requiresLogin,
          authenticatedStartPath,
        },
      })
      setPreview(response)
      setFailureContext(null)
      setSavedSuiteFiles([])
      setRefinedSpecCode('')
      setMessage(
        response.warnings.length
          ? `Codigo gerado com ${response.warnings.length} aviso(s). Revise antes de enviar ao QA Runner.`
          : `Codigo ${framework} gerado com sucesso.`,
      )
      setFailureSpecPath(response.suggestedPaths.specPath)
      setRunSpecPath(response.suggestedPaths.specPath)
    } catch (nextError) {
      setPreview(null)
      setError(nextError instanceof Error ? nextError.message : 'Nao foi possivel validar o blueprint.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleGenerateFailureContext() {
    if (!parsedBlueprint) {
      setError('Carregue um blueprint JSON valido antes de gerar o contexto de correcao.')
      return
    }

    setIsGeneratingFailureContext(true)
    setError('')

    try {
      const response = await generateCypressFailureContext({
        runResult: {
          suiteName,
          framework,
          command: '',
          specPath: failureSpecPath,
          workspacePath: '',
          baseUrl: failureBaseUrl,
          exitCode: Number(failureExitCode || 0),
          durationMs: Number(failureDurationMs || 0),
          stdout: failureStdout,
          stderr: failureStderr,
        },
        blueprint: parsedBlueprint,
      })
      setFailureContext(response)
      setMessage('Contexto de correcao gerado. Agora voce pode copiar e colar no Assistente QA Orbit.')
    } catch (nextError) {
      setFailureContext(null)
      setError(nextError instanceof Error ? nextError.message : 'Nao foi possivel gerar o contexto de correcao.')
    } finally {
      setIsGeneratingFailureContext(false)
    }
  }

  async function createWorkspaceStructure() {
    const response = await scaffoldAutomationWorkspace({
      framework,
      workspaceRoot,
      projectName: automationProjectName,
      moduleName: automationModuleName,
      submoduleName: automationSubmoduleName,
      suiteName,
    })

    setWorkspaceStructure(response)
    setSavedSuiteFiles([])
    setRunSpecPath(response.suggestedPaths.specPath || runSpecPath)
    return response
  }

  async function saveSuiteToWorkspace(structure: AutomationWorkspaceStructureResponse) {
    if (!preview) {
      const nextError = new Error('Valide o blueprint e gere o codigo antes de salvar a suite no workspace.')
      throw nextError
    }

    if (!effectiveSpecCode) {
      const nextError = new Error('Gere o codigo antes de salvar a suite no workspace.')
      throw nextError
    }

    const response = await saveAutomationSuiteToWorkspace({
      framework,
      workingDir: structure.workingDir,
      projectName: automationProjectName,
      suiteName,
      specPath: structure.suggestedPaths.specPath || preview.suggestedPaths.specPath,
      fixturePath: structure.suggestedPaths.fixturePath || preview.suggestedPaths.fixturePath,
      specCode: effectiveSpecCode,
      fixtureJson: preview.fixtureJson,
      requiredParams: requiresLogin ? ['email', 'password'] : undefined,
      tags: requiresLogin ? ['auth'] : undefined,
      overwrite: true,
    })

    setSavedSuiteFiles(response.savedFiles)
    setRunSpecPath(response.suite.spec)

    if (selectedProjectId) {
      saveQaRunnerWorkspace({
        projectId: selectedProjectId,
        projectName: automationProjectName || suiteName || 'Projeto automacao',
        workspacePath: response.workingDir,
      })
    }

    return response
  }

  async function handleScaffoldWorkspace() {
    setIsScaffoldingWorkspace(true)
    setError('')

    try {
      await createWorkspaceStructure()
      setMessage('Workspace estruturado com sucesso. Agora voce pode abrir a pasta na IDE e instalar o framework.')
    } catch (nextError) {
      setWorkspaceStructure(null)
      setError(nextError instanceof Error ? nextError.message : 'Nao foi possivel estruturar o workspace de automacao.')
    } finally {
      setIsScaffoldingWorkspace(false)
    }
  }

  async function handleSaveSuiteToWorkspace() {
    setIsSavingSuite(true)
    setError('')

    try {
      const structure = workspaceStructure || await createWorkspaceStructure()
      await saveSuiteToWorkspace(structure)
      setMessage('Suite salva no workspace e registrada para o QA Runner.')
    } catch (nextError) {
      setSavedSuiteFiles([])
      setError(nextError instanceof Error ? nextError.message : 'Nao foi possivel salvar a suite no workspace.')
    } finally {
      setIsSavingSuite(false)
    }
  }

  async function handlePrepareWorkspaceAndSaveSuite() {
    setIsScaffoldingWorkspace(true)
    setIsSavingSuite(true)
    setError('')

    try {
      const structure = await createWorkspaceStructure()
      await saveSuiteToWorkspace(structure)
      setMessage('Workspace preparado, suite salva e registrada para o QA Runner.')
    } catch (nextError) {
      setSavedSuiteFiles([])
      setError(nextError instanceof Error ? nextError.message : 'Nao foi possivel preparar o workspace e salvar a suite.')
    } finally {
      setIsScaffoldingWorkspace(false)
      setIsSavingSuite(false)
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Automacao"
        title="Automation Builder"
        description="Gere codigo a partir do blueprint refinado, revise os avisos e salve a suite no workspace usado pelo QA Runner."
        action={
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" onClick={() => window.open(QA_ORBIT_AUTOMATION_AGENT_URL, '_blank', 'noopener,noreferrer')}>
              <Sparkles className="mr-2 h-4 w-4" />
              Abrir agente IA
            </Button>
            <Button type="button" variant="secondary" onClick={handleLoadExample}>
              <Sparkles className="mr-2 h-4 w-4" />
              Carregar exemplo
            </Button>
            <Button type="button" onClick={() => void handleValidateBlueprint()} disabled={isGenerating}>
              <Code2 className="mr-2 h-4 w-4" />
              {isGenerating ? 'Gerando...' : 'Gerar codigo'}
            </Button>
          </div>
        }
      />

      <QuickTutorial
        title="Saida esperada"
        description={primaryHint}
        steps={quickSteps}
        currentStep={currentStepIndex}
        totalStepsLabel={workspaceStructure ? 'Passo 3 de 4' : preview ? 'Passo 2 de 4' : 'Passo 1 de 4'}
      />

      <section className="space-y-6">
        <div className="min-w-0 space-y-6">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passo 1</p>
                <h2 className="font-display text-xl font-bold text-foreground">Carregue o JSON refinado</h2>
                <p className="mt-1 text-sm text-muted">Use o JSON aprovado no Blueprint. Esta e a entrada oficial para gerar codigo.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => void handleImportFile(event)} />
                <Button type="button" variant="secondary" className="h-10 px-3" onClick={() => fileInputRef.current?.click()}>
                  <FileUp className="mr-2 h-4 w-4" />
                  Importar JSON
                </Button>
              </div>
            </div>

            <label className="space-y-2">
              <span className="text-sm font-semibold text-foreground">Cole o JSON aqui</span>
              <textarea
                value={rawBlueprint}
                onChange={(event) => setRawBlueprint(event.target.value)}
                placeholder='Cole aqui o JSON exportado pelo Smart Recorder, por exemplo: {"name":"login admin","steps":[...]}'
                className="min-h-[340px] w-full rounded-3xl border border-border bg-black/20 px-4 py-4 text-sm leading-6 text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
              />
            </label>

            <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={parsedBlueprint ? 'success' : 'neutral'}>
                  {parsedBlueprint ? 'JSON valido localmente' : 'Aguardando JSON valido'}
                </Badge>
                {summary ? <Badge tone="info">{summary.stepsCount} step(s)</Badge> : null}
                {summary?.environment ? <Badge tone="neutral">Ambiente: {summary.environment}</Badge> : null}
              </div>

              {summary ? (
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl border border-border bg-black/20 p-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-muted">Fluxo</p>
                    <p className="mt-2 text-sm font-semibold text-foreground">{summary.name}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-black/20 p-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-muted">Projeto</p>
                    <p className="mt-2 text-sm font-semibold text-foreground">{summary.project}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-black/20 p-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-muted">Status</p>
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      {preview ? 'Preview sincronizado com backend' : 'Blueprint ainda nao validado no backend'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  Depois que o JSON for reconhecido, clique em Validar blueprint. O QA Orbit vai avisar se faltar algo importante.
                </p>
              )}
            </div>
          </Card>

          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Passo 2</p>
              <h2 className="font-display text-xl font-bold text-foreground">Escolha framework e saida</h2>
              <p className="mt-1 text-sm text-muted">
                Para o tester, o essencial e escolher o framework e confirmar nomes. O QA Orbit monta os arquivos.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Tipo de teste</span>
                <select value={testType} onChange={(event) => setTestType(event.target.value as AutomationTestType)} className={selectClassName()}>
                  <option value="web-e2e">Web E2E</option>
                  <option value="api" disabled>API - em breve</option>
                  <option value="performance" disabled>Performance - em breve</option>
                  <option value="security" disabled>Security - em breve</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Framework</span>
                <select
                  value={framework}
                  onChange={(event) => {
                    const nextFramework = event.target.value as AutomationFramework
                    setFramework(nextFramework)
                    setLanguage(nextFramework === 'playwright' ? 'typescript' : 'javascript')
                    setSpecFileName(nextFramework === 'cypress' ? 'login-admin.cy.js' : nextFramework === 'playwright' ? 'login-admin.spec.ts' : 'login-admin.test.js')
                  }}
                  className={selectClassName()}
                >
                  <option value="cypress">Cypress</option>
                  <option value="playwright">Playwright</option>
                  <option value="selenium">Selenium</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Linguagem</span>
                <select value={language} onChange={(event) => setLanguage(event.target.value as AutomationLanguage)} className={selectClassName()}>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="java" disabled={framework !== 'selenium'}>Java - preparado</option>
                  <option value="python" disabled>Python - em breve</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Padrao</span>
                <select value={pattern} onChange={(event) => setPattern(event.target.value as AutomationPattern)} className={selectClassName()}>
                  <option value="simple">Simples</option>
                  <option value="pageObject" disabled>Page Object - em breve</option>
                  <option value="gherkin" disabled>Gherkin - em breve</option>
                </select>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Nome da suite</span>
                <Input value={suiteName} onChange={(event) => setSuiteName(event.target.value)} placeholder="login admin" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Nome do fixture</span>
                <Input value={fixtureFileName} onChange={(event) => setFixtureFileName(event.target.value)} placeholder="login-admin.json" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Nome da spec</span>
                <Input value={specFileName} onChange={(event) => setSpecFileName(event.target.value)} placeholder="login-admin.cy.js" />
              </label>
              <label className="space-y-2 md:col-span-3">
                <span className="text-sm font-semibold text-foreground">Base URL</span>
                <Input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://hml.exemplo.com.br" />
              </label>
            </div>

            <div className="rounded-3xl border border-border bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <label className="flex min-w-0 flex-1 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={requiresLogin}
                    onChange={(event) => setRequiresLogin(event.target.checked)}
                    className="mt-1 h-4 w-4 accent-cyan-300"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-foreground">Esta suite requer login</span>
                    <span className="mt-1 block text-sm text-muted">
                      O QA Orbit vai gerar `beforeEach(() =&gt; cy.login())` e pedir email/senha no Runner.
                    </span>
                  </span>
                </label>
                <Badge tone={requiresLogin ? 'success' : 'neutral'}>
                  {requiresLogin ? 'Login automatico' : 'Sem login'}
                </Badge>
              </div>

              {requiresLogin ? (
                <label className="mt-4 block space-y-2">
                  <span className="text-sm font-semibold text-foreground">Tela inicial apos login</span>
                  <Input
                    value={authenticatedStartPath}
                    onChange={(event) => setAuthenticatedStartPath(event.target.value)}
                    placeholder="/Dashboard/Index"
                  />
                  <p className="text-xs text-muted">
                    Use somente o caminho da tela autenticada. A Base URL continua sendo a raiz, por exemplo `http://localhost:5025/`.
                  </p>
                </label>
              ) : null}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <button
                type="button"
                onClick={() => setSpecMode('runner_based')}
                className="rounded-3xl border border-accent/35 bg-accent/10 p-4 text-left shadow-glow"
              >
                <p className="text-sm font-semibold text-foreground">Spec Cypress gerada</p>
                <p className="mt-2 text-sm text-muted">
                  O QA Orbit gera comandos Cypress revisaveis a partir do JSON refinado.
                </p>
              </button>

              <div className="rounded-3xl border border-border bg-white/[0.02] p-4 opacity-70">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-foreground">Refinamento assistido</p>
                  <Badge tone="info">IA</Badge>
                </div>
                <p className="mt-2 text-sm text-muted">
                  Use o agente para revisar seletores, variaveis e robustez antes de salvar.
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-accent/20 bg-accent/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Refinar com agente IA</p>
                  <p className="mt-1 text-sm text-muted">
                    Copie um pacote com JSON, framework e codigo gerado para revisar antes de salvar a suite.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleCopy('agent', buildAgentRefinementPrompt())}
                    disabled={!rawBlueprint.trim()}
                  >
                    <ClipboardCopy className="mr-2 h-4 w-4" />
                    {copyState === 'agent' ? 'Prompt copiado' : 'Copiar prompt'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => window.open(QA_ORBIT_AUTOMATION_AGENT_URL, '_blank', 'noopener,noreferrer')}>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Abrir agente
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void handleValidateBlueprint()} disabled={isGenerating || !rawBlueprint.trim()}>
                <Code2 className="mr-2 h-4 w-4" />
                {isGenerating ? 'Gerando codigo...' : 'Gerar codigo'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleCopy('agent', buildAgentRefinementPrompt())}
                disabled={!preview?.specCode}
              >
                <ClipboardCopy className="mr-2 h-4 w-4" />
                {copyState === 'agent' ? 'Prompt copiado' : 'Copiar para refinamento'}
              </Button>
            </div>

            <div className="space-y-3 rounded-3xl border border-border bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Codigo refinado pela IA</p>
                  <p className="mt-1 text-sm text-muted">
                    Cole aqui a spec retornada pelo agente. Se este campo estiver preenchido, ela sera usada ao salvar a suite.
                  </p>
                </div>
                <Badge tone={isUsingRefinedSpec ? 'success' : 'neutral'}>
                  {isUsingRefinedSpec ? 'Usando codigo refinado' : 'Usando codigo gerado'}
                </Badge>
              </div>

              <textarea
                value={refinedSpecCode}
                onChange={(event) => setRefinedSpecCode(event.target.value)}
                placeholder={"Cole aqui o retorno do agente, por exemplo:\n\ndescribe('EJL System - Login', () => { ... })"}
                className="min-h-[220px] w-full rounded-3xl border border-border bg-black/20 px-4 py-4 font-mono text-xs leading-5 text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                spellCheck={false}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRefinedSpecCode(preview?.specCode || '')}
                  disabled={!preview?.specCode}
                >
                  Usar codigo gerado como base
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRefinedSpecCode('')}
                  disabled={!refinedSpecCode.trim()}
                >
                  Limpar refinamento
                </Button>
              </div>
            </div>
          </Card>

          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Passo 3</p>
              <h2 className="font-display text-xl font-bold text-foreground">Salvar suite no workspace</h2>
              <p className="mt-1 text-sm text-muted">
                Esta e a acao principal: criar pastas, gravar arquivos e registrar a suite para aparecer no QA Runner.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 md:col-span-2">
                <span className="text-sm font-semibold text-foreground">Pasta base onde ficam os projetos</span>
                <Input
                  value={workspaceRoot}
                  onChange={(event) => setWorkspaceRoot(event.target.value)}
                  placeholder="Ex.: D:\\qa-orbit-automation-workspaces\\projetos"
                />
                <p className="text-xs text-muted">
                  Informe a pasta que contem os projetos. Nao coloque aqui `cypress\\e2e\\login`; essa parte o QA Orbit cria automaticamente.
                </p>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Projeto / workspace</span>
                <Input value={automationProjectName} onChange={(event) => setAutomationProjectName(event.target.value)} placeholder="ejl-system" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Modulo</span>
                <Input value={automationModuleName} onChange={(event) => setAutomationModuleName(event.target.value)} placeholder="login" />
              </label>
              <label className="space-y-2 md:col-span-2">
                <span className="text-sm font-semibold text-foreground">Submodulo / pasta opcional</span>
                <Input value={automationSubmoduleName} onChange={(event) => setAutomationSubmoduleName(event.target.value)} placeholder="Deixe vazio para salvar direto no modulo" />
              </label>
            </div>

            <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
              <p className="font-semibold text-foreground">Previa do local onde a suite sera salva</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Workspace do projeto</p>
                  <p className="mt-2 break-all text-foreground">{projectWorkspacePreview}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Spec</p>
                  <p className="mt-2 break-all text-foreground">{specPathPreview}</p>
                </div>
                <div className="md:col-span-2">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Fixture</p>
                  <p className="mt-2 break-all text-foreground">{fixturePathPreview}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void handlePrepareWorkspaceAndSaveSuite()} disabled={!effectiveSpecCode || isScaffoldingWorkspace || isSavingSuite}>
                <ClipboardCheck className="mr-2 h-4 w-4" />
                {isScaffoldingWorkspace || isSavingSuite ? 'Preparando...' : 'Preparar workspace e salvar suite'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleScaffoldWorkspace()} disabled={isScaffoldingWorkspace}>
                <FolderTree className="mr-2 h-4 w-4" />
                Criar so a estrutura
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleSaveSuiteToWorkspace()} disabled={!effectiveSpecCode || isSavingSuite}>
                <ClipboardCheck className="mr-2 h-4 w-4" />
                Salvar suite
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
              <p className="font-semibold text-foreground">Codigo que sera salvo</p>
              <p className="mt-2">
                {isUsingRefinedSpec
                  ? 'A suite sera gravada com o codigo refinado colado no Passo 2.'
                  : 'A suite sera gravada com o codigo gerado pelo QA Orbit.'}
              </p>
            </div>

            {error || message ? (
              <div className={cn('rounded-2xl border px-4 py-3 text-sm', error ? 'border-red-400/25 bg-red-400/10 text-red-100' : 'border-accent/25 bg-accent/10 text-cyan-100')}>
                <p className="font-semibold">{error ? 'Nao foi possivel salvar' : 'Status'}</p>
                <p className="mt-1">{error || message}</p>
              </div>
            ) : null}

            {workspaceStructure ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
                  <p className="font-semibold text-foreground">Workspace criado</p>
                  <p className="mt-2 break-all">{workspaceStructure.workingDir}</p>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted">Spec sugerida</p>
                      <p className="mt-2 break-all text-foreground">{workspaceStructure.suggestedPaths.specPath}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted">Fixture sugerido</p>
                      <p className="mt-2 break-all text-foreground">{workspaceStructure.suggestedPaths.fixturePath || '-'}</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {[
                    { label: 'Abrir no VS Code', command: workspaceStructure.commands.openInVscode },
                    { label: 'Abrir no Cursor', command: workspaceStructure.commands.openInCursor },
                    { label: 'Entrar na pasta', command: workspaceStructure.commands.enterDir },
                    { label: 'Instalar base Node', command: workspaceStructure.commands.npmInstall },
                    { label: 'Instalar framework', command: workspaceStructure.commands.frameworkInstall },
                    { label: 'Abrir framework', command: workspaceStructure.commands.openFramework },
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-foreground">{item.label}</p>
                        <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => void handleCopy('context', item.command)}>
                          <ClipboardCopy className="mr-2 h-4 w-4" />
                          Copiar
                        </Button>
                      </div>
                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-3 text-xs leading-6 text-foreground">
                        {item.command}
                      </pre>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                  <p className="font-semibold text-foreground">Arquivos base criados</p>
                  <ul className="mt-3 space-y-2">
                    {workspaceStructure.createdFiles.map((filePath) => (
                      <li key={filePath} className="break-all">{filePath}</li>
                    ))}
                  </ul>
                </div>

                {savedSuiteFiles.length ? (
                  <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-sm text-emerald-100">
                    <p className="font-semibold">Suite salva para o QA Runner</p>
                    <ul className="mt-3 space-y-2">
                      {savedSuiteFiles.map((filePath) => (
                        <li key={filePath} className="break-all">{filePath}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm text-muted">Passo 4</p>
                <h2 className="font-display text-xl font-bold text-foreground">Enviar para execucao</h2>
                <p className="mt-1 text-sm text-muted">
                  Depois de salvar fixture e spec no workspace, use o QA Runner para selecionar suite, informar parametros e registrar o resultado.
                </p>
              </div>
              <Button type="button" onClick={() => navigate('/automation/qa-runner')}>
                <PlaySquare className="mr-2 h-4 w-4" />
                Abrir QA Runner
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
              <p className="font-semibold text-foreground">O Builder termina aqui</p>
              <p className="mt-2">
                Esta tela prepara codigo e estrutura. Execucao, logs, evidencias e historico ficam no QA Runner.
              </p>
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              {error ? <AlertTriangle className="mt-0.5 h-5 w-5 text-lime-100" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 text-accent" />}
              <div>
                <p className="text-sm font-semibold text-foreground">{error ? 'Revisao necessaria' : 'Resumo da validacao'}</p>
                <p className="mt-1 text-sm text-muted">{error || message}</p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-accent" />
                <div>
                  <p className="text-sm text-muted">Opcional</p>
                  <h2 className="font-display text-xl font-bold text-foreground">Falhou ao executar?</h2>
                  <p className="mt-1 text-sm text-muted">Use esta parte so depois de rodar a suite no QA Runner e receber erro.</p>
                </div>
              </div>
              <Button type="button" variant="secondary" onClick={() => setShowFailureHelp((current) => !current)}>
                <LifeBuoy className="mr-2 h-4 w-4" />
                {showFailureHelp ? 'Ocultar correcao' : 'Abrir correcao assistida'}
              </Button>
            </div>
          </Card>

          {showFailureHelp ? (
          <Card className="space-y-5">
            <div className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-accent" />
              <div>
                <p className="text-sm text-muted">Correcao Assistida</p>
                <h2 className="font-display text-xl font-bold text-foreground">Cole o erro da automacao</h2>
                <p className="mt-1 text-sm text-muted">Copie stdout e stderr da execucao. O QA Orbit mascara dados sensiveis antes de gerar o contexto.</p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Spec</span>
                <Input value={failureSpecPath} onChange={(event) => setFailureSpecPath(event.target.value)} placeholder={runSpecPath || 'cypress/e2e/qa-orbit/login-admin.cy.js'} />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Base URL</span>
                <Input value={failureBaseUrl} onChange={(event) => setFailureBaseUrl(event.target.value)} placeholder="https://hml.exemplo.com.br/login" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Exit code</span>
                <Input value={failureExitCode} onChange={(event) => setFailureExitCode(event.target.value)} placeholder="1" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Duracao em ms</span>
                <Input value={failureDurationMs} onChange={(event) => setFailureDurationMs(event.target.value)} placeholder="12345" />
              </label>
            </div>

            <div className="grid gap-4">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">stdout</span>
                <textarea
                  value={failureStdout}
                  onChange={(event) => setFailureStdout(event.target.value)}
                  placeholder="Cole aqui o stdout da execucao"
                  className="min-h-[140px] w-full rounded-3xl border border-border bg-black/20 px-4 py-4 text-sm leading-6 text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">stderr</span>
                <textarea
                  value={failureStderr}
                  onChange={(event) => setFailureStderr(event.target.value)}
                  placeholder="Cole aqui o stderr da execucao"
                  className="min-h-[140px] w-full rounded-3xl border border-border bg-black/20 px-4 py-4 text-sm leading-6 text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                />
              </label>
            </div>

            <Button type="button" onClick={() => void handleGenerateFailureContext()} disabled={isGeneratingFailureContext}>
              <LifeBuoy className="mr-2 h-4 w-4" />
              {isGeneratingFailureContext ? 'Gerando contexto...' : 'Gerar contexto de correcao'}
            </Button>
          </Card>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Antes de copiar</p>
                <h2 className="font-display text-xl font-bold text-foreground">Avisos do blueprint</h2>
                <p className="mt-1 text-sm text-muted">Se quiser uma revisao assistida, abra o agente IA e envie o JSON refinado ou o codigo gerado.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={preview?.warnings.length ? 'warning' : 'success'}>
                  {preview?.warnings.length ? `${preview.warnings.length} aviso(s)` : 'Sem avisos'}
                </Badge>
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => window.open(QA_ORBIT_AUTOMATION_AGENT_URL, '_blank', 'noopener,noreferrer')}>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Refinar com IA
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {preview?.warnings.length ? (
                preview.warnings.map((warning, index) => {
                  const tone =
                    warning.code.includes('weak') || warning.code.includes('unsupported') || warning.code.includes('sensitive')
                      ? 'danger'
                      : 'warning'

                  return (
                    <div key={`${warning.code}-${warning.stepOrder ?? 'global'}-${index}`} className="rounded-2xl border border-border bg-black/20 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={tone}>{warning.code}</Badge>
                        {warning.stepOrder ? <Badge tone="neutral">Passo {warning.stepOrder}</Badge> : <Badge tone="neutral">Blueprint</Badge>}
                      </div>
                      <p className="mt-3 text-sm text-muted">{warning.message}</p>
                    </div>
                  )
                })
              ) : (
                <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                  Os warnings aparecem aqui depois da validacao do backend. Esta area destaca seletores fracos, valores sensiveis, actions nao suportadas e lacunas do blueprint.
                </div>
              )}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passo 3</p>
                <h2 className="font-display text-xl font-bold text-foreground">Copie o fixture JSON</h2>
                <p className="mt-1 text-sm text-muted">Salve este conteudo no arquivo indicado em Proximos passos.</p>
              </div>
              <Button type="button" variant="secondary" className="h-10 px-3" onClick={() => void handleCopy('fixture', preview?.fixtureJson || '')} disabled={!preview?.fixtureJson}>
                <ClipboardCopy className="mr-2 h-4 w-4" />
                {copyState === 'fixture' ? 'Fixture copiado' : 'Copiar fixture'}
              </Button>
            </div>

            <pre className="max-h-[360px] overflow-auto rounded-3xl border border-border bg-black/30 p-4 text-xs leading-6 text-foreground">
              {preview?.fixtureJson || '{\n  "name": "login admin"\n}'}
            </pre>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passo 3</p>
                <h2 className="font-display text-xl font-bold text-foreground">Copie a spec final</h2>
                <p className="mt-1 text-sm text-muted">
                  {isUsingRefinedSpec ? 'Mostrando o codigo refinado pela IA.' : 'Mostrando o codigo gerado pelo QA Orbit.'}
                </p>
              </div>
              <Button type="button" variant="secondary" className="h-10 px-3" onClick={() => void handleCopy('spec', effectiveSpecCode)} disabled={!effectiveSpecCode}>
                <ClipboardCopy className="mr-2 h-4 w-4" />
                {copyState === 'spec' ? 'Spec copiada' : 'Copiar spec'}
              </Button>
            </div>

            <pre className="max-h-[360px] overflow-auto rounded-3xl border border-border bg-black/30 p-4 text-xs leading-6 text-foreground">
              {effectiveSpecCode ||
                `import blueprint from '../../fixtures/qa-orbit/login-admin.json'\nimport { runQaOrbitBlueprint } from '../../support/qa-orbit/run-blueprint'\n\ndescribe('QA Orbit - Login admin', () => {\n  it('executa o fluxo exportado pelo QA Orbit', () => {\n    runQaOrbitBlueprint(blueprint)\n  })\n})`}
            </pre>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-accent" />
              <div>
                <p className="text-sm text-muted">Passo 4</p>
                <h2 className="font-display text-xl font-bold text-foreground">Onde colocar os arquivos</h2>
              </div>
            </div>

            <div className="space-y-3 text-sm text-muted">
              {framework === 'cypress' ? (
                <p>1. Salve o fixture em <span className="font-semibold text-foreground">{preview?.suggestedPaths.fixturePath || 'cypress/fixtures/qa-orbit/<nome>.json'}</span>.</p>
              ) : null}
              <p>{framework === 'cypress' ? '2' : '1'}. Salve a spec em <span className="font-semibold text-foreground">{preview?.suggestedPaths.specPath || 'tests/qa-orbit/<nome>.spec.ts'}</span>.</p>
              <p>{framework === 'cypress' ? '3' : '2'}. Abra o QA Runner, selecione o workspace e execute a suite por la.</p>
            </div>

            <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
              <div className="flex items-start gap-3">
                <PlaySquare className="mt-0.5 h-4 w-4 text-accent" />
                <p>
                  Se o blueprint usa <span className="font-semibold text-foreground">{'{{password}}'}</span>, passe a senha no campo Env. O QA Orbit preserva placeholders e sanitiza logs antes da correcao assistida.
                </p>
              </div>
            </div>
          </Card>

          {showFailureHelp ? (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Correcao Assistida por IA</p>
                <h2 className="font-display text-xl font-bold text-foreground">Contexto para o Assistente QA Orbit</h2>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="h-10 px-3"
                onClick={() => void handleCopy('context', failureContext?.contextText || '')}
                disabled={!failureContext?.contextText}
              >
                <ClipboardCopy className="mr-2 h-4 w-4" />
                {copyState === 'context' ? 'Contexto copiado' : 'Copiar contexto para Assistente QA Orbit'}
              </Button>
            </div>

            {failureContext ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={failureContext.detectedFailure.confidence === 'high' ? 'success' : failureContext.detectedFailure.confidence === 'medium' ? 'warning' : 'neutral'}>
                    Confianca: {failureContext.detectedFailure.confidence}
                  </Badge>
                  {failureContext.detectedFailure.stepOrder ? <Badge tone="info">Passo provavel {failureContext.detectedFailure.stepOrder}</Badge> : null}
                  {failureContext.detectedFailure.action ? <Badge tone="neutral">Action: {failureContext.detectedFailure.action}</Badge> : null}
                </div>

                <div className="rounded-2xl border border-border bg-black/20 p-4 text-sm text-muted">
                  <p className="font-semibold text-foreground">Erro principal</p>
                  <p className="mt-2">{failureContext.detectedFailure.message || 'Nao identificado com seguranca.'}</p>
                  <p className="mt-3 font-semibold text-foreground">Selector detectado</p>
                  <p className="mt-2 break-all">{failureContext.detectedFailure.selector || 'Nao identificado com seguranca.'}</p>
                </div>

                {failureContext.warnings.length ? (
                  <div className="space-y-3">
                    {failureContext.warnings.map((warning, index) => (
                      <div key={`${warning.code}-${warning.stepOrder ?? 'global'}-${index}`} className="rounded-2xl border border-border bg-black/20 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="warning">{warning.code}</Badge>
                          {warning.stepOrder ? <Badge tone="neutral">Passo {warning.stepOrder}</Badge> : null}
                        </div>
                        <p className="mt-3 text-sm text-muted">{warning.message}</p>
                      </div>
                    ))}
                  </div>
                ) : null}

                <pre className="max-h-[420px] overflow-auto rounded-3xl border border-border bg-black/30 p-4 text-xs leading-6 text-foreground">
                  {failureContext.contextText}
                </pre>
              </>
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                Cole stdout e stderr, depois clique em gerar contexto de correcao. O QA Orbit vai sanitizar os logs, mascarar dados sensiveis e montar um texto pronto para colar no Assistente QA Orbit.
              </div>
            )}
          </Card>
          ) : null}
        </div>
      </section>
    </div>
  )
}

import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ChevronDown, Copy, Download, FileJson, FileText, MoveDown, MoveUp, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { SectionHeader } from '@/components/ui/section-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { StatusBadge } from '@/components/ui/status-badge'
import type { AutomationActionType, AutomationBlueprint, AutomationBlueprintStep } from '@/types/automation-blueprint'
import { downloadBlueprintDocx, downloadBlueprintJson, downloadBlueprintMarkdown } from '@/utils/automation-blueprint-export'
import { buildCypressLine, extractContextFromHtml, stableContainsText, suggestSelector } from '@/utils/selector-suggestion'
import { cn } from '@/utils/cn'

const actionOptions: Array<{ value: AutomationActionType; label: string }> = [
  { value: 'click', label: 'Click' },
  { value: 'type', label: 'Type' },
  { value: 'select', label: 'Select' },
  { value: 'check', label: 'Check' },
  { value: 'uncheck', label: 'Uncheck' },
  { value: 'radio', label: 'Radio' },
  { value: 'submit', label: 'Submit' },
  { value: 'validate', label: 'Validate' },
  { value: 'wait', label: 'Wait' },
  { value: 'navigate', label: 'Navigate' },
]

const STORAGE_KEY = 'qa-orbit-automation-blueprint-draft'
const quickSteps = [
  {
    title: '1. Importe o JSON',
    description: 'Cole ou importe o JSON gerado pelo Smart Recorder.',
  },
  {
    title: '2. Revise os passos',
    description: 'Ajuste titulo, acao, alvo, valor e resultado esperado quando necessario.',
  },
  {
    title: '3. Fortaleca seletores',
    description: 'Use data-testid quando existir e trate alertas de seletor fraco.',
  },
  {
    title: '4. Envie ao Builder',
    description: 'Exporte o JSON refinado para gerar codigo no Automation Builder.',
  },
]

interface SmartRecorderBlueprintStep {
  order?: number
  action?: string
  target?: {
    strategy?: string
    selector?: string
    text?: string | null
    recommendedCommand?: string
    fallbackSelector?: string
  }
  value?: string | null
  expectedResult?: string
  selectorQuality?: string
  warning?: string
  improvementSuggestion?: string
}

interface SmartRecorderBlueprint {
  id?: string
  name?: string
  project?: {
    id?: number
    name?: string
  }
  startUrl?: string
  environment?: string
  steps?: SmartRecorderBlueprintStep[]
}

function isHtmlSnippet(value: string) {
  return String(value || '').trim().startsWith('<')
}

function isFriendlyElementType(value: string) {
  const normalized = String(value || '').toLowerCase()
  return (
    normalized.includes('caixa') ||
    normalized.includes('combo') ||
    normalized.includes('select') ||
    normalized.includes('mensagem') ||
    normalized.includes('alerta')
  )
}

function isPlaceholderRecorderText(value: string) {
  return /^passo\s+\d+$/i.test(String(value || '').trim())
}

function mapRecorderQualityToConfidence(quality: string | undefined) {
  const normalized = String(quality || '').toLowerCase()
  if (normalized === 'strong') return 'alta'
  if (normalized === 'medium') return 'media'
  if (normalized === 'weak') return 'baixa'
  return 'media'
}

function buildContainsExpression(selector: string, text: string) {
  const safeSelector = String(selector || 'body').replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  const safeText = stableContainsText(String(text || '')).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  return `cy.contains('${safeSelector}', '${safeText}')`
}

function normalizeContainsExpression(expression: string) {
  const raw = String(expression || '')
  const match = raw.match(/^cy\.contains\((['"])(.*?)\1,\s*(['"])(.*?)\3\)$/)
  if (!match) return raw
  const selector = match[2]
  const text = stableContainsText(match[4])
  return buildContainsExpression(selector, text)
}

function buildImportedRecorderSelectors(step: SmartRecorderBlueprintStep) {
  const target = step.target || {}
  const recommendedCommand = String(target.recommendedCommand || '')
  const selector = String(target.selector || '')
  const text = String(target.text || '')
  const fallbackSelector = String(target.fallbackSelector || '')
  const hasGenericTextAnchor = recommendedCommand === 'contains' && selector === 'body' && isPlaceholderRecorderText(text)

  if (recommendedCommand === 'get' && selector) {
    return {
      manualSelector: selector,
      manualAlternativeSelector: fallbackSelector,
    }
  }

  if (recommendedCommand === 'contains' && selector && text) {
    if (hasGenericTextAnchor && fallbackSelector) {
      return {
        manualSelector: fallbackSelector,
        manualAlternativeSelector: buildContainsExpression(selector, text),
      }
    }

    return {
      manualSelector: buildContainsExpression(selector, text),
      manualAlternativeSelector: fallbackSelector,
    }
  }

  return {
    manualSelector: selector || fallbackSelector,
    manualAlternativeSelector: selector && fallbackSelector && selector !== fallbackSelector ? fallbackSelector : '',
  }
}

function createHydratedStep(step: Partial<AutomationBlueprintStep> & Pick<AutomationBlueprintStep, 'id' | 'order'>): AutomationBlueprintStep {
  const baseStep: AutomationBlueprintStep = {
    id: step.id,
    order: step.order,
    title: step.title || '',
    screen: step.screen || '',
    action: step.action || 'click',
    actionLabel: step.actionLabel || '',
    elementType: step.elementType || 'button',
    visibleText: step.visibleText || '',
    htmlReference: step.htmlReference || '',
    elementId: step.elementId || '',
    elementClasses: step.elementClasses || [],
    elementName: step.elementName || '',
    dataTestId: step.dataTestId || '',
    manualSelector: step.manualSelector || '',
    manualAlternativeSelector: step.manualAlternativeSelector || '',
    typedValue: step.typedValue || '',
    expectedStepResult: step.expectedStepResult || '',
    notes: step.notes || '',
    imageUrl: step.imageUrl || '',
    frameId: step.frameId || '',
    sourceStrategy: step.sourceStrategy || '',
    sourceRecommendedCommand: step.sourceRecommendedCommand || '',
    sourceFallbackSelector: step.sourceFallbackSelector || '',
    sourceSelectorQuality: step.sourceSelectorQuality || '',
    sourceWarning: step.sourceWarning || '',
    suggestedSelector: '',
    alternativeSelector: '',
    selectorConfidence: 'revisao_manual',
    selectorReason: '',
    cypressLine: '',
    needsManualReview: true,
  }

  const htmlFromManualSelector = isHtmlSnippet(baseStep.manualSelector) ? baseStep.manualSelector : ''
  const htmlFromNotes = isHtmlSnippet(baseStep.notes) ? baseStep.notes : ''
  const htmlReference = baseStep.htmlReference || htmlFromManualSelector || htmlFromNotes
  const extractedContext = extractContextFromHtml(htmlReference)
  const manualSelector = htmlFromManualSelector ? '' : normalizeContainsExpression(baseStep.manualSelector)
  const manualAlternativeSelector = isHtmlSnippet(baseStep.manualAlternativeSelector) ? '' : normalizeContainsExpression(baseStep.manualAlternativeSelector)

  const mergedStep: AutomationBlueprintStep = {
    ...baseStep,
    htmlReference,
    manualSelector,
    manualAlternativeSelector,
    elementType:
      extractedContext.elementType && (!baseStep.elementType || isFriendlyElementType(baseStep.elementType))
        ? extractedContext.elementType
        : baseStep.elementType,
    visibleText: baseStep.visibleText || extractedContext.visibleText || '',
    elementId: baseStep.elementId || extractedContext.elementId || '',
    elementName: baseStep.elementName || extractedContext.elementName || '',
    dataTestId: baseStep.dataTestId || extractedContext.dataTestId || '',
    elementClasses:
      baseStep.elementClasses.length > 0 ? baseStep.elementClasses : extractedContext.elementClasses || [],
  }

  const suggestion = suggestSelector(mergedStep, mergedStep.action, mergedStep.typedValue, mergedStep.expectedStepResult)
  const preferredSelector = mergedStep.manualSelector || suggestion.suggestedSelector || suggestion.alternativeSelector
  const fallbackSelector = mergedStep.manualAlternativeSelector || suggestion.alternativeSelector
  const hasManualSelector = Boolean(mergedStep.manualSelector)
  const importedRecorderConfidence = mapRecorderQualityToConfidence(mergedStep.sourceSelectorQuality)
  const confidence = hasManualSelector
    ? mergedStep.sourceSelectorQuality
      ? importedRecorderConfidence
      : 'alta'
    : suggestion.selectorConfidence
  const manualReason = mergedStep.sourceRecommendedCommand || mergedStep.sourceStrategy
    ? [
        'Seletor importado do Smart Recorder.',
        mergedStep.sourceStrategy ? `Estrategia: ${mergedStep.sourceStrategy}.` : '',
        mergedStep.sourceRecommendedCommand ? `Comando: ${mergedStep.sourceRecommendedCommand}.` : '',
        mergedStep.sourceSelectorQuality ? `Qualidade original: ${mergedStep.sourceSelectorQuality}.` : '',
      ].filter(Boolean).join(' ')
    : 'Seletor principal informado manualmente pelo QA com base no DevTools.'
  const needsManualReview = hasManualSelector
    ? confidence === 'baixa' || confidence === 'revisao_manual'
    : suggestion.needsManualReview

  return {
    ...mergedStep,
    ...suggestion,
    suggestedSelector: preferredSelector,
    alternativeSelector: fallbackSelector,
    selectorConfidence: confidence,
    selectorReason: hasManualSelector ? manualReason : suggestion.selectorReason,
    cypressLine: buildCypressLine(mergedStep.action, preferredSelector, mergedStep.typedValue, mergedStep.expectedStepResult),
    needsManualReview,
  }
}

function createEmptyStep(order: number): AutomationBlueprintStep {
  return createHydratedStep({
    id: `manual-flow-step-${Date.now()}-${order}`,
    order,
    title: `Passo ${order}`,
    screen: '',
    action: 'click',
    actionLabel: '',
    elementType: 'button',
    visibleText: '',
    htmlReference: '',
    elementId: '',
    elementClasses: [],
    elementName: '',
    dataTestId: '',
    manualSelector: '',
    manualAlternativeSelector: '',
    typedValue: '',
    expectedStepResult: '',
    notes: '',
    imageUrl: '',
    frameId: '',
  })
}

const exampleBlueprint: AutomationBlueprint = {
  flowName: 'Fluxo manual com DevTools',
  system: 'Aplicacao web',
  module: 'Agendamento',
  objective: 'Montar um documento tecnico passo a passo para outra IA devolver o Cypress pronto.',
  preconditions: 'Usuario autenticado e tela correta aberta.',
  testData: 'Base homologacao | Usuario de teste',
  expectedResult: 'Fluxo documentado com seletores manuais confiaveis.',
  steps: [
    createHydratedStep({
      id: 'manual-flow-example-1',
      order: 1,
      title: 'Clicar em Adicionar Parcial',
      screen: 'Configuracao de Modelos de Avaliacao',
      action: 'click',
      actionLabel: 'Botao principal para incluir uma nova parcial',
      elementType: 'button',
      visibleText: 'Adicionar Parcial',
      manualSelector: '.gvux-configavaliacao-adicionar',
      manualAlternativeSelector: "cy.contains('button', 'Adicionar Parcial')",
      expectedStepResult: 'Formulario da parcial aberto',
      notes: 'Seletor coletado manualmente do DevTools.',
    }),
  ],
}

function hydrateBlueprint(blueprint: AutomationBlueprint): AutomationBlueprint {
  const steps = Array.isArray(blueprint.steps) ? blueprint.steps : []

  return {
    flowName: blueprint.flowName || '',
    system: blueprint.system || '',
    module: blueprint.module || '',
    objective: blueprint.objective || '',
    preconditions: blueprint.preconditions || '',
    testData: blueprint.testData || '',
    expectedResult: blueprint.expectedResult || '',
    steps: steps.map((step, index) =>
      createHydratedStep({
        ...step,
        id: step.id || `manual-flow-step-${Date.now()}-${index + 1}`,
        order: index + 1,
      }),
    ),
  }
}

function isSmartRecorderBlueprint(value: unknown): value is SmartRecorderBlueprint {
  const candidate = value as SmartRecorderBlueprint
  return Boolean(candidate?.startUrl && Array.isArray(candidate.steps) && candidate.steps.some((step) => step?.target))
}

function mapSmartRecorderAction(action: string | undefined): AutomationActionType {
  if (action === 'assertUrl') return 'assertUrl'
  if (action === 'assertText' || action === 'assertVisible' || action === 'assertion') return 'validate'
  if (action === 'type') return 'type'
  if (action === 'select') return 'select'
  if (action === 'check') return 'check'
  if (action === 'uncheck') return 'uncheck'
  if (action === 'submit') return 'submit'
  return 'click'
}

function buildSmartRecorderSelector(step: SmartRecorderBlueprintStep) {
  return buildImportedRecorderSelectors(step).manualSelector
}

function smartRecorderStepTitle(step: SmartRecorderBlueprintStep) {
  const action = mapSmartRecorderAction(step.action)
  const target = step.target || {}
  const label = stableContainsText(target.text || '') || target.selector || `passo ${step.order || ''}`
  const actionLabel = action === 'type' ? 'Preencher' : action === 'validate' || action === 'assertUrl' ? 'Validar' : 'Executar'
  return `${actionLabel} ${label}`.trim()
}

function smartRecorderToAutomationBlueprint(source: SmartRecorderBlueprint): AutomationBlueprint {
  const steps = [...(source.steps || [])]
    .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
    .map((step, index) => {
      const target = step.target || {}
      const action = mapSmartRecorderAction(step.action)
      const importedSelectors = buildImportedRecorderSelectors(step)
      const selector = buildSmartRecorderSelector(step)
      const visibleText = isPlaceholderRecorderText(target.text || '') ? '' : stableContainsText(target.text || '')
      const notes = [
        'Importado do Smart Recorder.',
        step.selectorQuality ? `Qualidade do seletor: ${step.selectorQuality}.` : '',
        step.warning || '',
        step.improvementSuggestion ? `Sugestao: ${step.improvementSuggestion}.` : '',
      ].filter(Boolean).join(' ')

      return createHydratedStep({
        id: `smart-recorder-step-${Date.now()}-${index + 1}`,
        order: index + 1,
        title: smartRecorderStepTitle(step),
        screen: source.project?.name || '',
        action,
        actionLabel: smartRecorderStepTitle(step),
        elementType: target.strategy === 'text' ? target.selector || 'element' : target.selector?.match(/^([a-z]+)/)?.[1] || 'element',
        visibleText,
        htmlReference: '',
        elementId: '',
        elementClasses: [],
        elementName: '',
        dataTestId: target.selector?.match(/\[data-testid=['"]([^'"]+)['"]]/)?.[1] || '',
        manualSelector: importedSelectors.manualSelector || selector,
        manualAlternativeSelector: importedSelectors.manualAlternativeSelector || '',
        typedValue: step.value || '',
        expectedStepResult: step.expectedResult || '',
        notes,
        sourceStrategy: target.strategy || '',
        sourceRecommendedCommand: target.recommendedCommand || '',
        sourceFallbackSelector: target.fallbackSelector || '',
        sourceSelectorQuality: step.selectorQuality || '',
        sourceWarning: step.warning || '',
      })
    })

  return {
    flowName: source.name || 'Fluxo importado do Smart Recorder',
    system: source.project?.name || '',
    module: '',
    objective: `Documentar e enriquecer o fluxo capturado pelo Smart Recorder.${source.startUrl ? ` URL inicial: ${source.startUrl}.` : ''}`,
    preconditions: source.environment ? `Ambiente: ${source.environment}` : '',
    testData: 'Valores parametrizados vindos do Smart Recorder, como {{password}}, devem ser preenchidos no QA Runner/cy.env().',
    expectedResult: '',
    steps,
  }
}

function loadStoredBlueprint(): AutomationBlueprint {
  if (typeof window === 'undefined') return exampleBlueprint

  try {
    const rawDraft = window.localStorage.getItem(STORAGE_KEY)
    if (!rawDraft) return exampleBlueprint
    return hydrateBlueprint(JSON.parse(rawDraft) as AutomationBlueprint)
  } catch {
    return exampleBlueprint
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-sm text-muted">
      <span>{label}</span>
      {children}
    </label>
  )
}

function getStepTargetLabel(step: AutomationBlueprintStep) {
  return step.visibleText || step.dataTestId || step.elementId || step.elementName || step.manualSelector || step.suggestedSelector || 'alvo nao definido'
}

function getStepReview(step: AutomationBlueprintStep) {
  if (step.sourceWarning || step.needsManualReview || step.selectorConfidence === 'baixa' || step.selectorConfidence === 'revisao_manual') {
    return {
      tone: 'warning',
      title: 'Revisar seletor antes de gerar',
      description: step.sourceWarning || step.selectorReason || 'Este passo ainda precisa de um seletor mais confiavel.',
    }
  }

  if (step.selectorConfidence === 'alta') {
    return {
      tone: 'success',
      title: 'Pronto para gerar automacao',
      description: step.selectorReason || 'O passo tem um seletor forte para seguir ao Builder.',
    }
  }

  return {
    tone: 'info',
    title: 'Bom, mas pode melhorar',
    description: step.selectorReason || 'O passo funciona, mas vale conferir se existe data-testid no sistema alvo.',
  }
}

export function AutomationBlueprintPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const initialBlueprintRef = useRef<AutomationBlueprint | null>(null)
  if (!initialBlueprintRef.current) {
    initialBlueprintRef.current = loadStoredBlueprint()
  }

  const [blueprint, setBlueprint] = useState<AutomationBlueprint>(() => initialBlueprintRef.current || exampleBlueprint)
  const [selectedStepId, setSelectedStepId] = useState<string>(() => initialBlueprintRef.current?.steps[0]?.id || '')
  const [saveStatus, setSaveStatus] = useState('Rascunho salvo neste navegador')
  const [pastedJson, setPastedJson] = useState('')
  const [showAdvancedStepEditor, setShowAdvancedStepEditor] = useState(false)
  const currentTutorialStep = useMemo(() => {
    if (blueprint.steps.length > 0) return 2
    if (blueprint.flowName || blueprint.system || blueprint.module) return 1
    return 0
  }, [blueprint.flowName, blueprint.module, blueprint.steps.length, blueprint.system])

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(blueprint))
      setSaveStatus('Rascunho salvo automaticamente neste navegador')
    } catch {
      setSaveStatus('Nao foi possivel salvar automaticamente neste navegador')
    }
  }, [blueprint])

  useEffect(() => {
    setShowAdvancedStepEditor(false)
  }, [selectedStepId])

  const selectedStep = blueprint.steps.find((step) => step.id === selectedStepId) || null
  const selectedStepReview = selectedStep ? getStepReview(selectedStep) : null

  const consolidatedCypress = useMemo(
    () => blueprint.steps.map((step) => step.cypressLine || '// passo sem linha Cypress').join('\n'),
    [blueprint.steps],
  )

  function updateBlueprint<K extends keyof AutomationBlueprint>(key: K, value: AutomationBlueprint[K]) {
    setBlueprint((current) => ({ ...current, [key]: value }))
  }

  function updateStep(stepId: string, updater: (step: AutomationBlueprintStep) => AutomationBlueprintStep) {
    setBlueprint((current) => ({
      ...current,
      steps: current.steps.map((step) => (step.id === stepId ? createHydratedStep(updater(step)) : step)),
    }))
  }

  function addStep() {
    setBlueprint((current) => {
      const step = createEmptyStep(current.steps.length + 1)
      setSelectedStepId(step.id)
      return {
        ...current,
        steps: [...current.steps, step],
      }
    })
  }

  function duplicateStep(stepId: string) {
    setBlueprint((current) => {
      const sourceIndex = current.steps.findIndex((step) => step.id === stepId)
      if (sourceIndex < 0) return current

      const sourceStep = current.steps[sourceIndex]
      const duplicatedStep = createHydratedStep({
        ...sourceStep,
        id: `manual-flow-step-${Date.now()}-${current.steps.length + 1}`,
        order: current.steps.length + 1,
        title: `${sourceStep.title || `Passo ${sourceStep.order}`} (copia)`,
      })

      const nextSteps = [
        ...current.steps,
        duplicatedStep,
      ].map((step, index) => createHydratedStep({ ...step, order: index + 1 }))

      setSelectedStepId(duplicatedStep.id)

      return {
        ...current,
        steps: nextSteps,
      }
    })
  }

  function removeStep(stepId: string) {
    setBlueprint((current) => {
      const nextSteps = current.steps
        .filter((step) => step.id !== stepId)
        .map((step, index) => createHydratedStep({ ...step, order: index + 1 }))

      const nextSelected = nextSteps[0]?.id || ''
      setSelectedStepId((currentSelected) => (currentSelected === stepId ? nextSelected : currentSelected))

      return {
        ...current,
        steps: nextSteps,
      }
    })
  }

  function moveStep(stepId: string, direction: -1 | 1) {
    setBlueprint((current) => {
      const steps = [...current.steps]
      const index = steps.findIndex((step) => step.id === stepId)
      const targetIndex = index + direction
      if (index < 0 || targetIndex < 0 || targetIndex >= steps.length) return current

      const temp = steps[index]
      steps[index] = steps[targetIndex]
      steps[targetIndex] = temp

      return {
        ...current,
        steps: steps.map((step, orderIndex) => createHydratedStep({ ...step, order: orderIndex + 1 })),
      }
    })
  }

  async function copyPreview() {
    await navigator.clipboard.writeText(consolidatedCypress)
  }

  function importBlueprintJsonContent(content: string) {
    try {
      const parsed = JSON.parse(content) as AutomationBlueprint | SmartRecorderBlueprint
      const importedBlueprint = isSmartRecorderBlueprint(parsed)
        ? smartRecorderToAutomationBlueprint(parsed)
        : hydrateBlueprint(parsed as AutomationBlueprint)
      setBlueprint(importedBlueprint)
      setSelectedStepId(importedBlueprint.steps[0]?.id || '')
      setPastedJson('')
      setSaveStatus(isSmartRecorderBlueprint(parsed) ? 'JSON do Smart Recorder importado para edicao manual' : 'JSON importado e salvo automaticamente neste navegador')
    } catch {
      setSaveStatus('Nao foi possivel importar o JSON informado')
    }
  }

  async function importBlueprintJson(file: File) {
    try {
      const content = await file.text()
      importBlueprintJsonContent(content)
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  return (
    <div className="flex w-full max-w-none flex-col gap-6 pb-16 pt-6">
      <SectionHeader
        eyebrow="Blueprint de Automacao"
        title="Refine o fluxo capturado"
        description="Transforme o JSON bruto do Smart Recorder em um blueprint limpo, revisado e pronto para gerar automacao."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void copyPreview()}>
              <Copy className="mr-2 h-4 w-4" />
              Copiar Cypress
            </Button>
            <Button variant="secondary" onClick={() => downloadBlueprintJson(blueprint)}>
              <FileJson className="mr-2 h-4 w-4" />
              Exportar JSON
            </Button>
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />
              Importar JSON
            </Button>
            <Button variant="secondary" onClick={() => downloadBlueprintMarkdown(blueprint)}>
              <FileText className="mr-2 h-4 w-4" />
              Exportar Markdown
            </Button>
            <Button onClick={() => void downloadBlueprintDocx(blueprint)}>
              <Download className="mr-2 h-4 w-4" />
              Exportar Word
            </Button>
          </div>
        }
      />

      <QuickTutorial
        title="Saida esperada"
        description="Ao final desta etapa, voce deve ter um JSON refinado: sem ruido, com passos claros e seletores revisados."
        steps={quickSteps}
        currentStep={currentTutorialStep}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void importBlueprintJson(file)
        }}
      />

      <div className="rounded-2xl border border-accent/20 bg-accent/8 px-4 py-3 text-sm text-muted">
        {saveStatus}. Se recarregar a pagina neste mesmo navegador, o rascunho sera recuperado automaticamente.
      </div>

      <Card className="space-y-4 border border-border/80 bg-white/[0.02]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm text-muted">Importacao rapida</p>
            <h2 className="font-display text-xl font-bold text-foreground">Colar JSON do Smart Recorder</h2>
            <p className="mt-1 text-sm text-muted">
              Cole aqui o JSON exportado pelo Smart Recorder para transformar os passos capturados em blueprint editavel.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => importBlueprintJsonContent(pastedJson)}
            disabled={!pastedJson.trim()}
          >
            <FileJson className="mr-2 h-4 w-4" />
            Importar JSON colado
          </Button>
        </div>
        <textarea
          value={pastedJson}
          onChange={(event) => setPastedJson(event.target.value)}
          className="min-h-[160px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 font-mono text-xs text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
          placeholder='Cole aqui o JSON exportado pelo Smart Recorder, por exemplo: { "name": "login admin", "steps": [...] }'
          spellCheck={false}
        />
      </Card>

      <div className="space-y-6">
        <Card className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nome do fluxo">
              <Input value={blueprint.flowName} onChange={(event) => updateBlueprint('flowName', event.target.value)} />
            </Field>
            <Field label="Sistema / local de teste">
              <Input value={blueprint.system} onChange={(event) => updateBlueprint('system', event.target.value)} />
            </Field>
            <Field label="Modulo">
              <Input value={blueprint.module} onChange={(event) => updateBlueprint('module', event.target.value)} />
            </Field>
            <Field label="Resultado esperado final">
              <Input value={blueprint.expectedResult} onChange={(event) => updateBlueprint('expectedResult', event.target.value)} />
            </Field>
          </div>

          <Field label="Objetivo do fluxo">
            <textarea
              value={blueprint.objective}
              onChange={(event) => updateBlueprint('objective', event.target.value)}
              className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
              placeholder="Explique o que esse fluxo precisa provar."
            />
          </Field>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Pre-condicoes">
              <textarea
                value={blueprint.preconditions}
                onChange={(event) => updateBlueprint('preconditions', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                placeholder="Usuario logado, pagina aberta, massa pronta..."
              />
            </Field>
            <Field label="Massa de teste">
              <textarea
                value={blueprint.testData}
                onChange={(event) => updateBlueprint('testData', event.target.value)}
                className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                placeholder="Base, unidade, usuario, parametros..."
              />
            </Field>
          </div>

          <Card className="space-y-4 border border-border/80 bg-white/[0.02]">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm text-muted">Passo 2</p>
                <h2 className="font-display text-xl font-bold text-foreground">Revise os passos</h2>
                <p className="mt-1 text-sm text-muted">Selecione um passo, ajuste somente o que for necessario e mantenha o fluxo enxuto.</p>
              </div>
              <Button variant="secondary" onClick={addStep}>
                <Plus className="mr-2 h-4 w-4" />
                Adicionar passo manual
              </Button>
            </div>

            <div className="grid gap-3">
              {blueprint.steps.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setSelectedStepId(step.id)}
                  className={cn(
                    'rounded-2xl border p-4 text-left transition',
                    selectedStep?.id === step.id ? 'border-accent/35 bg-accent/10 shadow-glow' : 'border-border bg-white/[0.02] hover:border-accent/20',
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2">
                      <p className="text-xs uppercase tracking-[0.18em] text-muted">Passo {step.order}</p>
                      <p className="font-semibold text-foreground">{step.title || 'Passo sem titulo'}</p>
                      <p className="text-sm text-muted">{step.actionLabel || 'Sem legenda do passo'}</p>
                      <p className="text-xs text-muted">{step.suggestedSelector || 'Sem seletor principal definido'}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge value={step.selectorConfidence} />
                      <Button
                        variant="ghost"
                        className="h-9 px-3"
                        onClick={(event) => {
                          event.stopPropagation()
                          duplicateStep(step.id)
                        }}
                        title="Copiar passo"
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-9 px-3"
                        onClick={(event) => {
                          event.stopPropagation()
                          moveStep(step.id, -1)
                        }}
                      >
                        <MoveUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-9 px-3"
                        onClick={(event) => {
                          event.stopPropagation()
                          moveStep(step.id, 1)
                        }}
                      >
                        <MoveDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-9 px-3"
                        onClick={(event) => {
                          event.stopPropagation()
                          removeStep(step.id)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </Card>

        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-sm text-muted">Editor do passo</p>
                <h2 className="font-display text-xl font-bold text-foreground">Revisao guiada</h2>
                <p className="mt-1 text-sm text-muted">Ajuste o que muda a automacao. Os detalhes tecnicos ficam no modo avancado.</p>
              </div>
              {selectedStep ? <StatusBadge value={selectedStep.selectorConfidence} /> : null}
            </div>

            {selectedStep ? (
              <div className="space-y-4">
                {selectedStepReview ? (
                  <div
                    className={cn(
                      'rounded-2xl border px-4 py-3 text-sm',
                      selectedStepReview.tone === 'success' && 'border-emerald-400/25 bg-emerald-400/10 text-emerald-100',
                      selectedStepReview.tone === 'warning' && 'border-amber-400/25 bg-amber-400/10 text-amber-100',
                      selectedStepReview.tone === 'info' && 'border-accent/25 bg-accent/10 text-cyan-100',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {selectedStepReview.tone === 'warning' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />}
                      <div>
                        <p className="font-semibold">{selectedStepReview.title}</p>
                        <p className="mt-1 opacity-90">{selectedStepReview.description}</p>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted">Acao</p>
                      <p className="mt-1 font-semibold text-foreground">{actionOptions.find((option) => option.value === selectedStep.action)?.label || selectedStep.action}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted">Alvo</p>
                      <p className="mt-1 break-words font-semibold text-foreground">{getStepTargetLabel(selectedStep)}</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4">
                  <Field label="Titulo do passo">
                    <Input
                      value={selectedStep.title}
                      onChange={(event) =>
                        updateStep(selectedStep.id, (current) => ({
                          ...current,
                          title: event.target.value,
                          actionLabel: current.actionLabel || event.target.value,
                        }))
                      }
                      placeholder="Ex.: Selecionar produto no resultado da busca"
                    />
                  </Field>

                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Acao">
                      <select
                        value={selectedStep.action}
                        onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, action: event.target.value as AutomationActionType }))}
                        className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none transition focus:border-accent/40"
                      >
                        {actionOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={selectedStep.action === 'type' ? 'Valor digitado' : selectedStep.action === 'select' ? 'Opcao selecionada' : 'Valor / dado do passo'}>
                      <Input
                        value={selectedStep.typedValue}
                        onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, typedValue: event.target.value }))}
                        placeholder={selectedStep.action === 'click' || selectedStep.action === 'submit' ? 'Opcional' : ''}
                      />
                    </Field>
                  </div>

                  <Field label="Alvo do passo">
                    <Input
                      value={selectedStep.visibleText}
                      onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, visibleText: event.target.value }))}
                      placeholder={getStepTargetLabel(selectedStep)}
                    />
                  </Field>

                  <Field label="Resultado esperado">
                    <Input
                      value={selectedStep.expectedStepResult}
                      onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, expectedStepResult: event.target.value }))}
                      placeholder="Ex.: produto adicionado ao carrinho"
                    />
                  </Field>
                </div>

                <Field label="Observacoes do passo">
                  <textarea
                    value={selectedStep.notes}
                    onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, notes: event.target.value }))}
                    className="min-h-[84px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                    placeholder="Contexto relevante para quem vai gerar ou revisar a automacao."
                  />
                </Field>

                <button
                  type="button"
                  onClick={() => setShowAdvancedStepEditor((current) => !current)}
                  className="flex w-full items-center justify-between rounded-2xl border border-border bg-white/[0.02] px-4 py-3 text-left text-sm text-foreground transition hover:border-accent/25"
                >
                  <span>Campos tecnicos avancados</span>
                  <ChevronDown className={cn('h-4 w-4 text-muted transition', showAdvancedStepEditor && 'rotate-180')} />
                </button>

                {showAdvancedStepEditor ? (
                  <div className="space-y-4 rounded-2xl border border-border bg-black/20 p-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Tela / modulo">
                        <Input value={selectedStep.screen} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, screen: event.target.value }))} />
                      </Field>
                      <Field label="Legenda do passo">
                        <Input value={selectedStep.actionLabel} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, actionLabel: event.target.value }))} />
                      </Field>
                      <Field label="Tipo do elemento">
                        <Input value={selectedStep.elementType} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, elementType: event.target.value }))} />
                      </Field>
                      <Field label="Seletor manual">
                        <Input value={selectedStep.manualSelector} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, manualSelector: event.target.value }))} />
                      </Field>
                      <Field label="Seletor alternativo">
                        <Input
                          value={selectedStep.manualAlternativeSelector}
                          onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, manualAlternativeSelector: event.target.value }))}
                        />
                      </Field>
                      <Field label="ID identificado">
                        <Input value={selectedStep.elementId} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, elementId: event.target.value }))} />
                      </Field>
                      <Field label="Name identificado">
                        <Input value={selectedStep.elementName} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, elementName: event.target.value }))} />
                      </Field>
                      <Field label="data-testid">
                        <Input value={selectedStep.dataTestId} onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, dataTestId: event.target.value }))} />
                      </Field>
                      <Field label="Classes">
                        <Input
                          value={selectedStep.elementClasses.join(' ')}
                          onChange={(event) =>
                            updateStep(selectedStep.id, (current) => ({
                              ...current,
                              elementClasses: event.target.value.split(/\s+/).map((item) => item.trim()).filter(Boolean),
                            }))
                          }
                        />
                      </Field>
                      <Field label="Estrategia do Recorder">
                        <Input value={selectedStep.sourceStrategy} readOnly />
                      </Field>
                      <Field label="Comando do Recorder">
                        <Input value={selectedStep.sourceRecommendedCommand} readOnly />
                      </Field>
                      <Field label="Qualidade original">
                        <Input value={selectedStep.sourceSelectorQuality} readOnly />
                      </Field>
                      <Field label="Fallback do Recorder">
                        <Input value={selectedStep.sourceFallbackSelector} readOnly />
                      </Field>
                    </div>

                    <Field label="HTML de referencia">
                      <textarea
                        value={selectedStep.htmlReference}
                        onChange={(event) => updateStep(selectedStep.id, (current) => ({ ...current, htmlReference: event.target.value }))}
                        className="min-h-[110px] w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40"
                        placeholder="Cole aqui o HTML cru retirado do DevTools, se quiser complementar."
                      />
                    </Field>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                Adicione um passo manual para comecar a documentacao.
              </div>
            )}
          </Card>

          {selectedStep ? (
            <Card className="space-y-4">
              <div>
                <p className="text-sm text-muted">Preview tecnico</p>
                <h2 className="font-display text-xl font-bold text-foreground">Seletor e comando Cypress</h2>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Seletor principal</p>
                  <p className="mt-2 text-sm text-foreground">{selectedStep.suggestedSelector || '-'}</p>
                </div>
                <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Seletor alternativo</p>
                  <p className="mt-2 text-sm text-foreground">{selectedStep.alternativeSelector || '-'}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-xs uppercase tracking-[0.18em] text-muted">Confianca</p>
                  <StatusBadge value={selectedStep.selectorConfidence} />
                </div>
                <p className="mt-3 text-sm text-muted">{selectedStep.selectorReason || 'Sem justificativa ainda.'}</p>
              </div>

              <div className="rounded-2xl border border-border bg-black/30 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-muted">Linha Cypress gerada</p>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-sm text-foreground">{selectedStep.cypressLine || '// passo sem linha Cypress'}</pre>
              </div>
            </Card>
          ) : null}

          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Preview final</p>
                <h2 className="font-display text-xl font-bold text-foreground">Fluxo Cypress consolidado</h2>
              </div>
              <Button variant="secondary" onClick={() => void copyPreview()}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-black/30 p-4">
              <pre className="overflow-x-auto whitespace-pre-wrap text-sm text-foreground">{consolidatedCypress}</pre>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

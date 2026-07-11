import { ensureExtension, sanitizeSlug, sanitizeSuiteName } from '../core/automation-types.js'

function buildNestedPath(...segments) {
  return segments.filter(Boolean).join('/').replace(/\\/g, '/')
}

function quoteJs(value) {
  return JSON.stringify(String(value ?? ''))
}

function getEnvPlaceholderKey(value) {
  const raw = String(value ?? '')
  const match = raw.match(/^\{\{(.+)}}$/)
  return match ? match[1] : ''
}

function resolveStepValueExpression(value) {
  const envKey = getEnvPlaceholderKey(value)
  if (envKey) return `env.${envKey}`
  return quoteJs(value)
}

function normalizeCypressExpression(selector) {
  const raw = String(selector || '').trim()
  if (!raw) return ''
  if (raw.startsWith('cy.get(') || raw.startsWith('cy.contains(')) return raw
  return `cy.get(${quoteJs(raw)})`
}

function buildTargetExpression(step) {
  const target = step.legacyTarget || {}
  const selector = String(step.selector || target.selector || '').trim()
  const text = String(target.text || '').trim()
  const recommendedCommand = String(target.recommendedCommand || '').trim()

  if (selector.startsWith('cy.contains(') || selector.startsWith('cy.get(')) {
    return selector
  }

  if (recommendedCommand === 'contains' && selector && text) {
    return `cy.contains(${quoteJs(selector)}, ${quoteJs(text)})`
  }

  if (step.action === 'click' && step.targetName && selector && selector === step.targetName) {
    return `cy.contains(${quoteJs(step.targetName)})`
  }

  return normalizeCypressExpression(selector)
}

function buildStepLine(step) {
  if (step.action === 'visit') {
    return `cy.visit(${resolveStepValueExpression(step.value || step.selector || '/')})`
  }

  if (step.action === 'wait') {
    return `cy.wait(${Number(step.value || 1000) || 1000})`
  }

  if (step.action === 'assertUrl') {
    const expected = String(step.expected || step.value || '').trim()
    return expected
      ? `cy.url().should('include', ${quoteJs(expected)})`
      : '// Revisao manual: assertUrl sem valor esperado'
  }

  const targetExpression = buildTargetExpression(step)
  if (!targetExpression) {
    return `// Revisao manual: step ${step.order} sem seletor confiavel`
  }

  if (step.action === 'fill') {
    const envKey = getEnvPlaceholderKey(step.value)
    if (envKey) {
      return `cy.env([${quoteJs(envKey)}]).then(({ ${envKey} }) => { ${targetExpression}.should('be.visible').clear().type(${envKey} || '', { log: false }) })`
    }

    return `${targetExpression}.should('be.visible').clear().type(${resolveStepValueExpression(step.value)}, { log: false })`
  }

  if (step.action === 'select') {
    const envKey = getEnvPlaceholderKey(step.value)
    if (envKey) {
      return `cy.env([${quoteJs(envKey)}]).then(({ ${envKey} }) => { ${targetExpression}.should('be.visible').select(${envKey} || '') })`
    }

    return `${targetExpression}.should('be.visible').select(${resolveStepValueExpression(step.value)})`
  }

  if (step.action === 'assertText') {
    const expected = step.expected || step.value || step.targetName
    const envKey = getEnvPlaceholderKey(expected)
    if (envKey) {
      return `cy.env([${quoteJs(envKey)}]).then(({ ${envKey} }) => { ${targetExpression}.should('contain.text', ${envKey} || '') })`
    }

    return `${targetExpression}.should('contain.text', ${resolveStepValueExpression(expected)})`
  }

  return `${targetExpression}.should('be.visible').click()`
}

function pathFromUrl(value, fallback = '/') {
  try {
    const parsed = new URL(String(value || ''))
    return `${parsed.pathname || '/'}${parsed.search || ''}${parsed.hash || ''}`
  } catch {
    return fallback
  }
}

function buildDirectCypressSpec(blueprint, suiteName, options = {}) {
  const requiresLogin = Boolean(options.requiresLogin)
  const authenticatedStartPath = String(options.authenticatedStartPath || pathFromUrl(blueprint.baseUrl, '/Dashboard/Index')).trim() || '/Dashboard/Index'
  const lines = [
    `describe('QA Orbit - ${suiteName}', () => {`,
  ]

  if (requiresLogin) {
    lines.push('  beforeEach(() => {')
    lines.push('    cy.login()')
    lines.push(`    cy.visit(${quoteJs(authenticatedStartPath)})`)
    lines.push('  })')
    lines.push('')
  }

  lines.push("  it('executa o fluxo gerado pelo QA Orbit', () => {")
  if (!requiresLogin) {
    lines.push('    const configuredBaseUrl = Cypress.config(\'baseUrl\')')
    lines.push(`    cy.visit(configuredBaseUrl ? '/' : ${quoteJs(blueprint.baseUrl || '/')})`)
    lines.push('')
  }

  for (const step of blueprint.steps) {
    lines.push(`    cy.log(${quoteJs(`${step.order} - ${step.action} - ${step.targetName || step.selector || 'step'}`)})`)
    lines.push(`    ${buildStepLine(step)}`)
    lines.push('')
  }

  lines.push('  })')
  lines.push('})')
  return lines.join('\n')
}

function toLegacyRunnerBlueprint(blueprint) {
  return {
    id: blueprint.id || '',
    name: blueprint.name,
    project: blueprint.project || { id: '', name: '' },
    startUrl: blueprint.baseUrl,
    environment: blueprint.environment || '',
    steps: blueprint.steps.map((step, index) => ({
      order: Number(step.order || index + 1),
      action: step.legacyAction || (step.action === 'fill' ? 'type' : step.action),
      target: step.legacyTarget || {
        strategy: step.targetName && !step.selector.includes('[') && !step.selector.includes('.') ? 'text' : 'css',
        selector: step.selector || 'body',
        text: step.targetName || null,
        recommendedCommand: step.targetName && step.action === 'click' ? 'contains' : 'get',
        fallbackSelector: step.selector || '',
      },
      value: step.value || null,
      variableName: /^\{\{[^{}]+\}\}$/.test(step.value || '') ? String(step.value).slice(2, -2) : null,
      expectedResult: step.expected || '',
      selectorQuality: 'medium',
      warning: step.notes || '',
      improvementSuggestion: '',
    })),
  }
}

export function generateCypress(blueprint, options = {}) {
  const slug = sanitizeSlug(options.suiteName || blueprint.name || 'qa-orbit-suite')
  const suiteName = sanitizeSuiteName(options.suiteName || blueprint.name)
  const fixtureFileName = ensureExtension(options.fixtureFileName || `${slug}.json`, '.json', slug)
  const specFileName = ensureExtension(options.specFileName || blueprint.specName || `${slug}.cy.js`, '.cy.js', slug)
  const modulePath = sanitizeSlug(options.moduleName || '', '')
  const submodulePath = sanitizeSlug(options.submoduleName || '', '')
  const fixturePath = buildNestedPath('cypress', 'fixtures', 'qa-orbit', modulePath, submodulePath, fixtureFileName)
  const specPath = buildNestedPath('cypress', 'e2e', modulePath || 'qa-orbit', submodulePath, specFileName)
  const runnerBlueprint = toLegacyRunnerBlueprint(blueprint)
  const specCode = buildDirectCypressSpec(blueprint, suiteName, options)

  return {
    framework: 'cypress',
    blueprint: runnerBlueprint,
    fixtureJson: JSON.stringify(runnerBlueprint, null, 2),
    specCode,
    files: [
      { path: fixturePath, kind: 'fixture', content: JSON.stringify(runnerBlueprint, null, 2) },
      { path: specPath, kind: 'spec', content: specCode },
    ],
    suggestedPaths: {
      fixturePath,
      specPath,
    },
  }
}

import fs from 'node:fs/promises'
import path from 'node:path'
import { sanitizeSlug } from './automation-types.js'
import { assertSafeWorkingDir, assertSafeWorkspaceRoot, isInsideDirectory } from '../runner/safe-workspace.js'

const RUN_BLUEPRINT_HELPER = `function getEnvPlaceholderKey(value) {
  const match = String(value).match(/^\\{\\{(.+)}}$/)
  return match ? match[1] : ''
}

function withResolvedValue(value, callback) {
  const envKey = getEnvPlaceholderKey(value)

  if (envKey) {
    cy.env([envKey]).then((values) => callback(values[envKey] || ''))
    return
  }

  callback(value || '')
}

function isPlaceholderRecorderText(value) {
  return /^passo\\s+\\d+$/i.test(String(value || '').trim())
}

function isInvalidPlaceholderStep(step) {
  const target = step.target || {}
  return target.recommendedCommand === 'contains' && target.selector === 'body' && isPlaceholderRecorderText(target.text) && !target.fallbackSelector
}

function getTarget(step) {
  const target = step.target || {}

  if (target.recommendedCommand === 'contains') {
    return cy.contains(target.selector || 'body', target.text || '')
  }

  return cy.get(target.selector)
}

function runStep(step) {
  if (isInvalidPlaceholderStep(step)) {
    throw new Error(\`Step \${step.order} foi capturado como texto generico (\${step.target?.text}). Regrave ou refine o blueprint antes de rodar.\`)
  }

  cy.log(\`\${step.order} - \${step.action}\`)

  const el = getTarget(step)

  if (step.action === 'click') {
    el.should('be.visible').click()
    return
  }

  if (step.action === 'type' || step.action === 'fill') {
    withResolvedValue(step.value, (value) => {
      el.should('be.visible').clear().type(value, { log: false })
    })
    return
  }

  if (step.action === 'select') {
    withResolvedValue(step.value, (value) => {
      el.should('be.visible').select(value)
    })
    return
  }

  if (step.action === 'check') {
    el.should('be.visible').check()
    return
  }

  if (step.action === 'uncheck') {
    el.should('be.visible').uncheck()
    return
  }

  if (step.action === 'submit') {
    el.should('be.visible').submit()
    return
  }

  if (step.action === 'assertText') {
    withResolvedValue(step.value, (value) => {
      el.should('contain.text', value)
    })
    return
  }

  if (step.action === 'assertUrl') {
    const expected = step.expectedResult || step.value
    if (!expected) {
      throw new Error('Step ' + step.order + ' assertUrl sem resultado esperado.')
    }
    cy.url().should('include', expected)
    return
  }

  if (step.action === 'assertVisible') {
    el.should('be.visible')
  }
}

export function runQaOrbitBlueprint(blueprint) {
  if (!blueprint?.startUrl) {
    throw new Error('Blueprint sem startUrl.')
  }

  const configuredBaseUrl = Cypress.config('baseUrl')
  cy.visit(configuredBaseUrl ? '/' : blueprint.startUrl)

  const runnableSteps = [...(blueprint.steps || [])].filter((step) => !isInvalidPlaceholderStep(step))

  if (!runnableSteps.length) {
    throw new Error('Blueprint sem passos executaveis. Os steps salvos parecem ser textos genericos como Passo 1/Passo 2. Regrave o fluxo no Smart Recorder e salve a suite novamente.')
  }

  runnableSteps
    .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
    .forEach(runStep)
}
`

function buildPosixPath(...segments) {
  return segments.filter(Boolean).join('/').replace(/\\/g, '/')
}

function createPackageJson(projectSlug, framework) {
  const scripts = {
    cypress: {
      'cy:open': 'cypress open',
      'cy:run': 'cypress run',
    },
    playwright: {
      'pw:open': 'playwright test --ui',
      'pw:run': 'playwright test',
    },
    selenium: {
      test: 'node tests/index.js',
    },
  }[framework] || {}
  const devDependencies = {
    cypress: {
      cypress: '^15.18.1',
    },
    playwright: {
      '@playwright/test': '^1.57.0',
    },
    selenium: {
      'selenium-webdriver': '^4.39.0',
    },
  }[framework] || {}

  return JSON.stringify({
    name: `${projectSlug}-automation`,
    version: '1.0.0',
    private: true,
    type: 'module',
    scripts,
    devDependencies,
  }, null, 2)
}

function createManifest(projectSlug, projectName) {
  return JSON.stringify({
    projectKey: projectSlug,
    projectName,
    suites: [],
  }, null, 2)
}

function createReadme({ projectName, framework, moduleSlug, submoduleSlug }) {
  return `# Workspace de automacao ${projectName}

Framework principal: ${framework}

Estrutura criada pelo QA Orbit:

\`\`\`text
${projectName}
  ${framework === 'cypress' ? 'cypress' : 'tests'}/
    ${moduleSlug}/
      ${submoduleSlug}/
\`\`\`

Proximos passos:

1. Abra a pasta no VS Code ou Cursor.
2. Rode \`npm install\`.
3. Instale o framework escolhido.
4. Gere ou copie as specs e fixtures pelo QA Orbit.
`
}

function createCypressConfig() {
  return `import { defineConfig } from 'cypress'

export default defineConfig({
  allowCypressEnv: false,
  e2e: {
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    video: true,
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 10000,
  },
})
`
}

function createCypressSupportFile() {
  return `import './commands'
`
}

function createCypressCommandsFile() {
  return `Cypress.Commands.add('login', () => {
  cy.env(['email', 'password', 'loginSuccessPath']).then(({ email, password, loginSuccessPath }) => {
    expect(email, 'variavel de ambiente email').to.be.a('string').and.not.be.empty
    expect(password, 'variavel de ambiente password').to.be.a('string').and.not.be.empty

    cy.session(
      ['qa-orbit-login', email],
      () => {
        cy.visit('/')

        cy.get('#Email')
          .should('be.visible')
          .and('be.enabled')
          .clear()
          .type(email, { log: false })

        cy.get('#Senha')
          .should('be.visible')
          .and('be.enabled')
          .clear()
          .type(password, { log: false })

        cy.contains('button', 'Entrar agora')
          .should('be.visible')
          .and('be.enabled')
          .click()

        if (loginSuccessPath) {
          cy.location('pathname', { timeout: 15000 }).should('include', loginSuccessPath)
        }
      },
      {
        cacheAcrossSpecs: true,
      },
    )
  })
})
`
}

function createPlaywrightConfig() {
  return `import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    trace: 'on-first-retry',
  },
})
`
}

function createSeleniumIndex() {
  return `console.log('Workspace Selenium estruturado pelo QA Orbit. Adicione aqui o bootstrap dos seus testes.');`
}

async function writeIfMissing(filePath, content) {
  const existing = await fs.stat(filePath).catch(() => null)
  if (existing) return false
  await fs.writeFile(filePath, content, 'utf8')
  return true
}

function normalizeRelativePath(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\/+/, '').trim()
}

async function writeWorkspaceFile(workingDir, relativePath, content, overwrite = true) {
  const normalizedRelativePath = normalizeRelativePath(relativePath)
  if (!normalizedRelativePath || normalizedRelativePath.includes('\0')) {
    const error = new Error('Caminho de arquivo invalido.')
    error.statusCode = 400
    throw error
  }

  const absolutePath = path.resolve(workingDir, normalizedRelativePath)
  if (!isInsideDirectory(workingDir, absolutePath)) {
    const error = new Error('Arquivo fora do workspace de automacao.')
    error.statusCode = 400
    throw error
  }

  const existing = await fs.stat(absolutePath).catch(() => null)
  if (existing && !overwrite) {
    const error = new Error(`Arquivo ja existe: ${normalizedRelativePath}`)
    error.statusCode = 409
    throw error
  }

  await fs.mkdir(path.dirname(absolutePath), { recursive: true })
  await fs.writeFile(absolutePath, String(content || ''), 'utf8')
  return normalizedRelativePath
}

async function upsertSuiteManifest(workingDir, suite) {
  const manifestPath = path.join(workingDir, 'qa-orbit.suites.json')
  const raw = await fs.readFile(manifestPath, 'utf8').catch(() => '')
  const manifest = raw
    ? JSON.parse(raw)
    : {
        projectKey: sanitizeSlug(suite.projectName || 'projeto-automacao', 'projeto-automacao'),
        projectName: suite.projectName || 'Projeto automacao',
        suites: [],
      }

  const suites = Array.isArray(manifest.suites) ? manifest.suites : []
  const nextSuite = {
    id: suite.id,
    name: suite.name,
    spec: suite.spec,
    description: suite.description || '',
    requiredParams: Array.isArray(suite.requiredParams) ? suite.requiredParams : [],
    tags: Array.isArray(suite.tags) ? suite.tags : [],
  }
  const existingIndex = suites.findIndex((item) => item.id === nextSuite.id || item.spec === nextSuite.spec)

  if (existingIndex >= 0) {
    suites[existingIndex] = {
      ...suites[existingIndex],
      ...nextSuite,
    }
  } else {
    suites.push(nextSuite)
  }

  const nextManifest = {
    ...manifest,
    suites,
  }

  await fs.writeFile(manifestPath, JSON.stringify(nextManifest, null, 2), 'utf8')
  return 'qa-orbit.suites.json'
}

function extractRequiredParams(...contents) {
  const params = new Set()

  for (const content of contents) {
    const text = String(content || '')
    if (/\bcy\.login\(\s*\)/.test(text)) {
      params.add('email')
      params.add('password')
    }

    const patterns = [
      /cy\.env\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
      /cy\.env\(\s*\[([^\]]+)]\s*\)/g,
      /\{\{([^{}]+)}}/g,
    ]

    for (const match of text.matchAll(patterns[0])) {
      params.add(match[1])
    }

    for (const match of text.matchAll(patterns[1])) {
      for (const keyMatch of match[1].matchAll(/['"`]([^'"`]+)['"`]/g)) {
        params.add(keyMatch[1])
      }
    }

    for (const match of text.matchAll(patterns[2])) {
      params.add(match[1])
    }
  }

  return Array.from(params)
    .map((param) => String(param || '').trim())
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right))
}

function frameworkInstallCommand(framework) {
  if (framework === 'playwright') return 'npm install -D @playwright/test && npx playwright install'
  if (framework === 'selenium') return 'npm install selenium-webdriver'
  return 'npm install -D cypress'
}

function frameworkStartCommand(framework) {
  if (framework === 'playwright') return 'npm run pw:open'
  if (framework === 'selenium') return 'npm test'
  return 'npm run cy:open'
}

export async function scaffoldAutomationWorkspace(input = {}) {
  const framework = String(input.framework || 'cypress').toLowerCase()
  const workspaceRoot = await assertSafeWorkspaceRoot(
    input.workspaceRoot || process.env.QA_ORBIT_AUTOMATION_WORKSPACE_ROOT || path.join(process.cwd(), 'automation-workspaces'),
  )

  const projectSlug = sanitizeSlug(input.projectName || 'projeto-automacao', 'projeto-automacao')
  const moduleSlug = sanitizeSlug(input.moduleName || 'modulo', 'modulo')
  const submoduleSlug = sanitizeSlug(input.submoduleName || '', '')
  const suiteSlug = sanitizeSlug(input.suiteName || 'suite', 'suite')
  const projectName = String(input.projectName || 'Projeto automacao').trim() || 'Projeto automacao'

  const workingDir = path.join(workspaceRoot, projectSlug)
  await fs.mkdir(workingDir, { recursive: true })

  const relativeSpecPath = framework === 'cypress'
    ? buildPosixPath('cypress', 'e2e', moduleSlug, submoduleSlug, `${suiteSlug}.cy.js`)
    : buildPosixPath('tests', moduleSlug, submoduleSlug, framework === 'playwright' ? `${suiteSlug}.spec.ts` : `${suiteSlug}.test.js`)
  const relativeFixturePath = framework === 'cypress'
    ? buildPosixPath('cypress', 'fixtures', 'qa-orbit', moduleSlug, submoduleSlug, `${suiteSlug}.json`)
    : ''

  const dirs = framework === 'cypress'
    ? [
        path.join(workingDir, 'cypress', 'e2e', moduleSlug, submoduleSlug || ''),
        path.join(workingDir, 'cypress', 'fixtures', 'qa-orbit', moduleSlug, submoduleSlug || ''),
        path.join(workingDir, 'cypress', 'support', 'qa-orbit'),
      ]
    : [
        path.join(workingDir, 'tests', moduleSlug, submoduleSlug),
      ]

  for (const dir of dirs) {
    await fs.mkdir(dir, { recursive: true })
  }

  const createdFiles = []
  const packageJsonPath = path.join(workingDir, 'package.json')
  if (await writeIfMissing(packageJsonPath, createPackageJson(projectSlug, framework))) createdFiles.push(path.relative(workingDir, packageJsonPath).replace(/\\/g, '/'))

  const manifestPath = path.join(workingDir, 'qa-orbit.suites.json')
  if (await writeIfMissing(manifestPath, createManifest(projectSlug, projectName))) createdFiles.push(path.relative(workingDir, manifestPath).replace(/\\/g, '/'))

  const readmePath = path.join(workingDir, 'README.md')
  if (await writeIfMissing(readmePath, createReadme({ projectName, framework, moduleSlug, submoduleSlug }))) createdFiles.push(path.relative(workingDir, readmePath).replace(/\\/g, '/'))

  let helperPath = ''
  if (framework === 'cypress') {
    const configPath = path.join(workingDir, 'cypress.config.js')
    if (await writeIfMissing(configPath, createCypressConfig())) createdFiles.push(path.relative(workingDir, configPath).replace(/\\/g, '/'))

    const supportFilePath = path.join(workingDir, 'cypress', 'support', 'e2e.js')
    if (await writeIfMissing(supportFilePath, createCypressSupportFile())) createdFiles.push(path.relative(workingDir, supportFilePath).replace(/\\/g, '/'))

    const commandsFilePath = path.join(workingDir, 'cypress', 'support', 'commands.js')
    if (await writeIfMissing(commandsFilePath, createCypressCommandsFile())) createdFiles.push(path.relative(workingDir, commandsFilePath).replace(/\\/g, '/'))

    const helperFilePath = path.join(workingDir, 'cypress', 'support', 'qa-orbit', 'run-blueprint.js')
    if (await writeIfMissing(helperFilePath, RUN_BLUEPRINT_HELPER)) createdFiles.push(path.relative(workingDir, helperFilePath).replace(/\\/g, '/'))
    helperPath = 'cypress/support/qa-orbit/run-blueprint.js'
  }

  if (framework === 'playwright') {
    const configPath = path.join(workingDir, 'playwright.config.ts')
    if (await writeIfMissing(configPath, createPlaywrightConfig())) createdFiles.push(path.relative(workingDir, configPath).replace(/\\/g, '/'))
  }

  if (framework === 'selenium') {
    const indexPath = path.join(workingDir, 'tests', 'index.js')
    if (await writeIfMissing(indexPath, createSeleniumIndex())) createdFiles.push(path.relative(workingDir, indexPath).replace(/\\/g, '/'))
  }

  return {
    framework,
    workspaceRoot,
    workingDir,
    createdPaths: {
      projectRoot: workingDir,
      specDir: path.dirname(relativeSpecPath).replace(/\\/g, '/'),
      fixtureDir: relativeFixturePath ? path.dirname(relativeFixturePath).replace(/\\/g, '/') : '',
      helperPath,
      manifestPath: 'qa-orbit.suites.json',
      readmePath: 'README.md',
    },
    suggestedPaths: {
      specPath: relativeSpecPath,
      fixturePath: relativeFixturePath,
    },
    commands: {
      openInVscode: `code "${workingDir}"`,
      openInCursor: `cursor "${workingDir}"`,
      enterDir: `cd "${workingDir}"`,
      npmInstall: 'npm install',
      frameworkInstall: frameworkInstallCommand(framework),
      openFramework: frameworkStartCommand(framework),
    },
    createdFiles,
    warnings: [
      'A estrutura foi criada, mas as dependencias ainda precisam ser instaladas manualmente.',
      'Revise se a pasta escolhida e a raiz oficial do workspace antes de gerar suites reais.',
    ],
  }
}

export async function saveAutomationSuiteToWorkspace(input = {}) {
  const framework = String(input.framework || 'cypress').toLowerCase()
  const workingDir = await assertSafeWorkingDir(input.workingDir)
  const specPath = normalizeRelativePath(input.specPath)
  const fixturePath = normalizeRelativePath(input.fixturePath)
  const savedFiles = []

  if (!specPath) {
    const error = new Error('Informe o caminho da spec.')
    error.statusCode = 400
    throw error
  }

  if (!input.specCode) {
    const error = new Error('Codigo da spec nao informado.')
    error.statusCode = 400
    throw error
  }

  if (framework === 'cypress' && fixturePath && input.fixtureJson) {
    savedFiles.push(await writeWorkspaceFile(workingDir, fixturePath, input.fixtureJson, input.overwrite !== false))
  }

  savedFiles.push(await writeWorkspaceFile(workingDir, specPath, input.specCode, input.overwrite !== false))

  const suiteSlug = sanitizeSlug(input.suiteName || path.basename(specPath, path.extname(specPath)), 'suite')
  const requiredParams = Array.isArray(input.requiredParams) && input.requiredParams.length
    ? input.requiredParams
    : extractRequiredParams(input.specCode, input.fixtureJson)
  const manifestPath = await upsertSuiteManifest(workingDir, {
    id: `${framework}:${specPath}`,
    name: input.suiteName || path.basename(specPath),
    spec: specPath,
    description: input.description || 'Suite gerada pelo Automation Builder.',
    requiredParams,
    tags: [framework, 'qa-orbit', ...(Array.isArray(input.tags) ? input.tags : [])],
    projectName: input.projectName,
  })

  if (!savedFiles.includes(manifestPath)) savedFiles.push(manifestPath)

  return {
    framework,
    workingDir,
    suite: {
      id: `${framework}:${specPath}`,
      name: input.suiteName || suiteSlug.replace(/-/g, ' '),
      spec: specPath,
    },
    savedFiles,
    manifestPath,
  }
}

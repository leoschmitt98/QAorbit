function resolveValue(value) {
  if (!value) return ''
  const match = String(value).match(/^\{\{(.+)}}$/)
  if (match) return Cypress.env(match[1]) || ''
  return value
}

function getTarget(step) {
  const target = step.target || {}

  if (target.recommendedCommand === 'contains') {
    return cy.contains(target.selector || 'body', target.text || '')
  }

  return cy.get(target.selector)
}

function runStep(step) {
  cy.log(`${step.order} - ${step.action}`)
  const el = getTarget(step)

  if (step.action === 'click') return el.should('be.visible').click()
  if (step.action === 'type') return el.should('be.visible').clear().type(resolveValue(step.value), { log: false })
  if (step.action === 'select') return el.should('be.visible').select(resolveValue(step.value))
  if (step.action === 'check') return el.should('be.visible').check()
  if (step.action === 'uncheck') return el.should('be.visible').uncheck()
  if (step.action === 'submit') return el.should('be.visible').submit()
  if (step.action === 'assertText') return el.should('contain.text', resolveValue(step.value))
  if (step.action === 'assertVisible') return el.should('be.visible')
}

export function runQaOrbitBlueprint(blueprint) {
  if (!blueprint?.startUrl) throw new Error('Blueprint sem startUrl.')

  const configuredBaseUrl = Cypress.config('baseUrl')
  cy.visit(configuredBaseUrl ? '/' : blueprint.startUrl)

  ;[...(blueprint.steps || [])]
    .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
    .forEach(runStep)
}

import blueprint from '../../../fixtures/qa-orbit/vendas/pdv/realizando-venda-dinheiro.json'
import { runQaOrbitBlueprint } from '../../../support/qa-orbit/run-blueprint'

describe('QA Orbit - EJL System - Vendas / PDV', () => {
  it('realiza uma venda em dinheiro', () => {
    runQaOrbitBlueprint(blueprint)
  })
})

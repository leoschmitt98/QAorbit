import blueprint from '../../fixtures/qa-orbit/login/login-admin.json'
import { runQaOrbitBlueprint } from '../../support/qa-orbit/run-blueprint'

describe('QA Orbit - Login admin', () => {
  it('executa o fluxo de login admin', () => {
    runQaOrbitBlueprint(blueprint)
  })
})

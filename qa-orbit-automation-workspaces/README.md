# QA Orbit Automation Workspaces

Esta pasta e a raiz copiavel dos workspaces de automacao gerados pelo QA Orbit.

## Organizacao

```text
qa-orbit-automation-workspaces/
  projetos/
    _modelo-projeto/
    ejl-system/
```

Cada pasta dentro de `projetos/` representa um projeto automatizado independente.

No QA Runner, aponte sempre para a pasta do projeto, por exemplo:

```text
C:\Users\Pichau\Desktop\WorkSpaceQA\qa-orbit-automation-workspaces\projetos\ejl-system
```

Nao aponte para a raiz `qa-orbit-automation-workspaces`, porque o Runner precisa encontrar o `package.json`, o `cypress.config.js` e o `qa-orbit.suites.json` dentro do projeto escolhido.

## Padrao Interno Do Projeto

```text
projetos/
  nome-do-projeto/
    package.json
    cypress.config.js
    qa-orbit.suites.json
    cypress/
      e2e/
        modulo/
          submodulo/
            nome-da-suite.cy.js
      fixtures/
        qa-orbit/
          modulo/
            submodulo/
              nome-da-suite.json
      support/
        qa-orbit/
          run-blueprint.js
```

Exemplo:

```text
ejl-system/
  cypress/
    e2e/
      login/
        login-admin.cy.js
      vendas/
        pdv/
          realizando-venda-dinheiro.cy.js
    fixtures/
      qa-orbit/
        login/
          login-admin.json
        vendas/
          pdv/
            realizando-venda-dinheiro.json
```

## Papel De Cada Pasta

- `projetos/`: agrupa todos os projetos automatizados.
- `projetos/ejl-system/`: workspace Cypress de um projeto especifico.
- `cypress/e2e/`: ficam as specs executaveis.
- `cypress/e2e/login/`: suites do modulo Login.
- `cypress/e2e/vendas/pdv/`: suites do modulo Vendas, submodulo PDV.
- `cypress/fixtures/qa-orbit/`: ficam os blueprints JSON usados pelas specs.
- `cypress/support/qa-orbit/`: helpers reutilizaveis do QA Orbit.
- `qa-orbit.suites.json`: indice lido pelo QA Runner para listar suites.

## Fluxo Recomendado

1. Smart Recorder grava o fluxo.
2. Blueprint revisa os passos.
3. Automation Builder gera spec e fixture.
4. Automation Builder salva os arquivos no workspace.
5. QA Runner aponta para `projetos/<nome-do-projeto>` e executa as suites.


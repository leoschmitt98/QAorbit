# QA Orbit Automation

Branch focada em transformar o QA Orbit em uma plataforma especializada em automacao de testes.

Posicionamento desta versao:

```text
QA Orbit Automation - plataforma para acelerar a criacao, geracao e execucao de automacoes de teste.
```

O produto foi simplificado para um fluxo principal:

```text
Planejar -> Gravar -> Gerar -> Executar

Smart Recorder -> Blueprint de Automacao -> Automation Builder -> QA Runner
```

## Objetivo Da Branch

Esta branch remove a sensacao de plataforma geral de QA e concentra a experiencia na criacao de automacoes.

Permanecem como modulos principais:

- Dashboard Automation
- Projetos
- Smart Recorder
- Blueprint de Automacao
- Automation Builder
- QA Runner
- Configuracoes

Itens como central de agentes, gestao de testes, bugs, dados, testes tecnicos, labs e historicos separados foram removidos ou deixados fora da navegacao principal quando nao fazem parte do fluxo de automacao.

## Fluxo De Trabalho

### 1. Criar Ou Selecionar Projeto

Antes de gravar um fluxo, crie ou selecione um projeto no QA Orbit.

O projeto e importante porque:

- organiza as sessoes do Smart Recorder;
- define onde os blueprints pertencem;
- ajuda o Automation Builder a sugerir nomes de workspace;
- permite o Runner encontrar suites por projeto.

### 2. Smart Recorder

Use o Smart Recorder para capturar o fluxo real no sistema alvo.

Ele gera um JSON com:

- acoes do usuario;
- seletores;
- textos visiveis;
- valores digitados parametrizados;
- qualidade do seletor;
- sugestoes de melhoria, como `data-testid`.

O recorder tambem possui um pequeno painel dentro da tela alvo para indicar se a gravacao esta ativa, pausada ou se precisa colar o snippet novamente apos troca de pagina.

Para fluxos com login ou dados sensiveis, valores como senha devem virar placeholders:

```text
{{email}}
{{password}}
```

### 3. Blueprint De Automacao

Cole o JSON do Smart Recorder no Blueprint de Automacao.

Nesta etapa voce revisa o fluxo antes de virar codigo:

- remove ruido;
- ajusta titulos dos passos;
- fortalece seletores;
- adiciona resultado esperado;
- adiciona verificacao final do teste;
- valida se o fluxo esta pronto para gerar automacao.

Exemplos de verificacao final:

```text
URL contem /Dashboard/Index
Texto visivel: Venda finalizada com sucesso
Elemento visivel: [data-testid="dashboard"]
```

### 4. Automation Builder

O Automation Builder recebe o JSON refinado do Blueprint e gera a suite automatizada.

Ele permite:

- escolher framework, linguagem e padrao;
- definir nome da suite, fixture e spec;
- marcar se a suite requer login;
- informar a tela inicial apos login;
- gerar codigo Cypress;
- colar codigo refinado por IA;
- salvar a suite no workspace Cypress.

Quando o campo de codigo refinado pela IA estiver preenchido, o QA Orbit salva esse codigo como spec principal.

### 5. Agente De IA Para Refinar Codigo

Esta branch esta preparada para trabalhar com o agente:

```text
QA Orbit Automation Engineer
https://chatgpt.com/g/g-6a500b3c6e9c8191a2f5cb8f750e99d1-qa-orbit-automation-engineer
```

O fluxo sugerido e:

1. Gerar o JSON refinado no Blueprint.
2. Abrir o agente pelo Automation Builder.
3. Enviar o JSON para o agente.
4. Pedir um codigo Cypress mais robusto.
5. Colar o retorno no campo de codigo refinado.
6. Salvar a suite no workspace.

A base de instrucao do agente esta em:

```text
docs/qa-orbit-automation-agent.md
```

### 6. QA Runner

O QA Runner executa suites salvas no workspace Cypress.

Ele permite:

- apontar o caminho do workspace;
- buscar suites salvas;
- agrupar por modulo;
- informar Base URL;
- informar variaveis como `email` e `password`;
- executar specs Cypress;
- visualizar resultado, screenshots e videos.

Para o exemplo local usado no desenvolvimento:

```text
Pasta base dos projetos:
D:\qa-orbit-automation-workspaces\projetos

Workspace do projeto EJL:
D:\qa-orbit-automation-workspaces\projetos\ejl-system

Base URL:
http://localhost:5025/
```

## Login Como Comando Reutilizavel

Fluxos de login devem ser salvos como uma suite propria, mas as demais suites podem usar login como comando reutilizavel.

O workspace gerado pelo QA Orbit cria:

```text
cypress/support/e2e.js
cypress/support/commands.js
```

O comando principal e:

```js
cy.login()
```

Para suites que precisam iniciar autenticadas, marque no Automation Builder:

```text
Esta suite requer login
```

Depois informe a tela inicial apos login, por exemplo:

```text
/Dashboard/Index
```

Assim o spec gerado usa:

```js
beforeEach(() => {
  cy.login()
  cy.visit('/Dashboard/Index')
})
```

## Estrutura De Workspaces Cypress

A estrutura recomendada e:

```text
qa-orbit-automation-workspaces/
  projetos/
    _modelo-projeto/
      cypress/
        e2e/
          login/
          vendas/
            pdv/
        fixtures/
          qa-orbit/
        support/
          commands.js
          e2e.js
      cypress.config.js
      package.json
      qa-orbit.suites.json
```

Cada projeto deve ficar dentro de `projetos`:

```text
projetos/
  ejl-system/
  outro-sistema/
  terceiro-sistema/
```

Dentro de cada projeto:

- `cypress/e2e`: specs executaveis;
- `cypress/fixtures/qa-orbit`: JSONs/blueprints usados pela suite;
- `cypress/support`: comandos reutilizaveis, como login;
- `qa-orbit.suites.json`: manifest usado pelo QA Runner para listar suites;
- `package.json`: dependencias do workspace Cypress;
- `cypress.config.js`: configuracao do Cypress.

## Banco De Dados

Esta branch usa um banco separado para automacao:

```text
orbit_automation
```

Crie o banco no SQL Server e execute:

```text
scripts/sql/orbit-automation-schema.sql
```

Exemplo de `.env`:

```env
DB_SERVER=127.0.0.1
DB_INSTANCE=
DB_DATABASE=orbit_automation
DB_USER=qaorbit_user
DB_PASSWORD=troque-esta-senha
DB_PORT=1433
DB_ENCRYPT=false
DB_TRUST_SERVER_CERTIFICATE=true
DB_TRUSTED_CONNECTION=false
API_PORT=3001
AUTH_SECRET=troque-este-segredo-em-producao
AUTH_BOOTSTRAP_EMAIL=admin@qaorbit.local
AUTH_BOOTSTRAP_PASSWORD=troque-esta-senha
AUTH_BOOTSTRAP_NAME=Administrador QA Orbit Automation
AUTH_BOOTSTRAP_ROLE=admin
```

## Instalacao Local

Instale as dependencias:

```bash
npm install
```

Crie o `.env`:

```bash
copy .env.example .env
```

Inicie o backend:

```bash
npm run backend
```

Em outro terminal, inicie o frontend:

```bash
npm run dev
```

Build de validacao:

```bash
npm run build
```

## Cypress Nos Workspaces

Quando um workspace Cypress for criado, entre nele e instale as dependencias:

```bash
cd D:\qa-orbit-automation-workspaces\projetos\ejl-system
npm install
```

Exemplo de execucao manual:

```bash
npx cypress run --spec cypress/e2e/login/login.cy.js --config baseUrl=http://localhost:5025/
```

No uso normal, a execucao deve ser feita pelo QA Runner.

## Cuidados Importantes

- Nao hardcode login, senha, token ou dados sensiveis no spec.
- Use placeholders como `{{email}}` e `{{password}}` no Recorder/Blueprint.
- Informe os valores sensiveis no QA Runner.
- Prefira `data-testid`, `data-cy` ou `data-test`.
- Evite `nth-child`, `nth-of-type`, classes visuais e caminhos CSS longos.
- Em fluxos de venda, mantenha apenas uma acao finalizadora. Se o botao de confirmar pagamento ja conclui a venda, nao force `submit()` do formulario depois.
- Sempre adicione uma verificacao final para confirmar que o teste passou.

## Status Da Branch

Esta branch entrega uma versao mais enxuta do QA Orbit, focada em automacao:

- navegacao simplificada;
- dashboard especifico de automacao;
- recorder com suporte a snippet e painel na tela alvo;
- blueprint com revisao guiada;
- builder com geracao/salvamento de suites;
- integracao operacional com agente de IA;
- runner preparado para executar suites Cypress por workspace;
- banco `orbit_automation` isolado do QA Orbit original.

# Guia de Preenchimento do Blueprint e Automacao

Este guia ensina como preencher um fluxo para que ele possa virar documentacao tecnica, blueprint JSON, spec Cypress e execucao futura no QA Orbit.

Ele cobre quatro pontos do produto:

- `Blueprint de Automacao`: documentacao manual e enriquecimento do fluxo;
- `Smart Recorder`: captura de interacoes e exportacao de JSON;
- `Automation Builder`: preview, workspace, execucao e contexto de falha;
- `QA Runner`: execucao de suites Cypress externas.

## 1. Objetivo do blueprint

Um blueprint deve responder:

- qual fluxo foi validado;
- em qual sistema, projeto, modulo e ambiente;
- quais passos foram executados;
- quais elementos foram usados;
- como localizar cada elemento;
- quais valores sao variaveis;
- qual resultado esperado de cada passo;
- como esse fluxo pode virar Cypress.

## 2. Dados gerais do fluxo

### Nome do fluxo

Use nome funcional e especifico.

Bom:

```text
Criar agendamento com confirmacao de servico
```

Ruim:

```text
Teste tela
```

### Sistema ou local de teste

Informe o produto, portal ou area.

Exemplo:

```text
Painel Administrativo
```

### Modulo

Informe o modulo funcional principal.

Exemplo:

```text
Agendamento
```

### Objetivo

Explique o que o fluxo prova.

Exemplo:

```text
Validar que um usuario autorizado consegue criar um agendamento e visualizar mensagem de sucesso.
```

### Pre-condicoes

Liste o que precisa estar pronto:

- usuario autenticado;
- permissao correta;
- ambiente HML disponivel;
- massa criada;
- dados externos configurados.

### Massa de teste

Registre dados que ajudam a reproduzir, sem expor segredo.

Exemplo:

```text
Cliente HML | Perfil admin | Servico padrao | Data futura disponivel
```

### Resultado esperado final

Descreva a entrega do fluxo inteiro.

Exemplo:

```text
Agendamento criado com status Confirmado e mensagem de sucesso visivel.
```

## 3. Como preencher um passo

Cada passo deve ser claro para humano e util para automacao.

Campos principais:

- titulo do passo;
- tela ou modulo;
- acao;
- legenda;
- nome do elemento;
- tipo do elemento;
- seletor manual;
- valor;
- resultado esperado;
- HTML de referencia;
- observacoes.

Exemplo:

```text
Titulo: Clicar em Salvar
Acao: click
Elemento: Botao Salvar
Tipo: button
Seletor: [data-cy='save-schedule']
Resultado esperado: O formulario e enviado e a mensagem de sucesso aparece.
```

## 4. Acoes recomendadas

### click

Use para botoes, links, cards clicaveis, opcoes de menu e abertura de combo.

### type

Use para campos de texto, senha, numero, busca e textarea.

Valores sensiveis devem virar variaveis:

```text
{{password}}
{{token}}
{{cpf}}
```

### select

Use quando o elemento for um `<select>` real.

Em combo legado, prefira dois passos:

1. click para abrir;
2. click para escolher a opcao.

### check / uncheck

Use para checkbox ou switches com comportamento equivalente.

### submit

Use quando o formulario dispara submit real.

### assertion / assertVisible / assertText / validate

Use para confirmar mensagem, status, texto, tabela ou estado final.

Exemplo:

```js
cy.contains('Agendamento salvo com sucesso').should('be.visible')
```

## 5. Seletores bons e ruins

Ordem recomendada:

1. `data-testid`
2. `data-cy`
3. `data-test`
4. ID estavel
5. `name`
6. `aria-label`
7. `cy.contains(selector, texto)`
8. CSS curto como fallback

Exemplos bons:

```text
[data-cy='schedule-save']
[data-testid='admin-login-submit']
#descricaoModelo
[name='descricaoModelo']
[aria-label='Senha']
cy.contains('button', 'Salvar')
```

Exemplos ruins:

```text
button
div
.btn.primary
div > div > form > button
button:nth-child(3)
#ext-gen218
```

IDs como `ext-gen218` costumam ser dinamicos em frameworks legados.

## 6. Seletor manual x HTML de referencia

Use `Seletor manual` quando voce ja sabe exatamente como localizar o elemento.

Use `HTML de referencia` quando quer fornecer contexto do DevTools para analise.

Exemplo de HTML util:

```html
<input type="text" id="descricaoModelo" name="descricaoModelo" class="x-form-text x-form-field">
```

O Assistente pode extrair:

- id;
- name;
- tipo;
- texto;
- aria-label;
- classes;
- risco de seletor dinamico.

## 7. Smart Recorder no fluxo de blueprint

Use o Smart Recorder quando o fluxo pode ser executado no navegador.

Passo a passo:

1. Abra `Smart Recorder`.
2. Selecione projeto.
3. Informe nome do fluxo, URL inicial e ambiente.
4. Crie a sessao.
5. Copie o snippet.
6. Cole no console do sistema alvo.
7. Execute o fluxo manual.
8. Volte ao QA Orbit e atualize os passos.
9. Edite, reordene ou exclua passos.
10. Adicione passos manuais quando necessario.
11. Exporte o JSON.

O Recorder pode pausar, retomar e finalizar uma sessao.

## 8. O que revisar no JSON exportado

Revise:

- ordem dos passos;
- action;
- selector;
- recommendedCommand;
- value;
- variableName;
- selectorQuality;
- warning;
- improvementSuggestion;
- expectedResult.

Exemplo de passo bom:

```json
{
  "order": 1,
  "action": "click",
  "target": {
    "strategy": "css",
    "selector": "[data-cy='save-schedule']",
    "text": null,
    "recommendedCommand": "get",
    "fallbackSelector": "button"
  },
  "value": null,
  "variableName": null,
  "expectedResult": "Formulario enviado com sucesso",
  "selectorQuality": "strong",
  "warning": "",
  "improvementSuggestion": ""
}
```

## 9. Como usar Automation Builder

Use quando o blueprint JSON ja existe ou quando quer testar um exemplo.

Fluxo recomendado:

1. Carregue exemplo ou importe JSON.
2. Defina nomes de projeto, modulo, submodulo e suite.
3. Gere o preview.
4. Copie fixture, spec e comandos sugeridos.
5. Estruture o workspace, se necessario.
6. Informe working directory, base URL e env.
7. Execute spec ou bateria.
8. Consulte historico.
9. Gere contexto de falha se algo quebrar.

O Assistente deve explicar que o preview e ponto de partida. O usuario deve revisar assertions, seletores e variaveis antes de confiar em regressao.

## 10. Variaveis de ambiente e dados sensiveis

Nao usar senha literal no blueprint, spec ou prompt.

Prefira:

```text
{{password}}
{{username}}
{{baseUrl}}
```

No Cypress:

```js
const password = Cypress.env('password')
```

No QA Runner ou Automation Builder, informe valores via campos de ambiente/parametros.

## 11. Estrutura sugerida de workspace Cypress

```text
cypress-workspace/
  cypress/
    e2e/
      agendamento/
        criar-agendamento.cy.js
    fixtures/
      qa-orbit/
        criar-agendamento.json
    support/
      qa-orbit/
        run-blueprint.js
  cypress.config.js
  package.json
  qa-orbit.suites.json
```

## 12. Manifesto qa-orbit.suites.json

Recomendado para o QA Runner encontrar suites com nome e metadados.

```json
{
  "suites": [
    {
      "id": "agendamento-criar",
      "name": "Criar agendamento",
      "spec": "cypress/e2e/agendamento/criar-agendamento.cy.js",
      "description": "Valida criacao de agendamento",
      "requiredParams": ["username", "password"],
      "tags": ["agendamento", "regressao"]
    }
  ]
}
```

## 13. Como usar QA Runner depois do blueprint

Use quando a spec ja esta no workspace.

Passos:

1. Abra `QA Runner`.
2. Selecione projeto.
3. Informe ou escolha o workspace Cypress.
4. Salve o workspace.
5. Carregue suites.
6. Marque uma ou varias suites.
7. Informe base URL, usuario, senha e env extra.
8. Execute.
9. Analise logs e falhas.

## 14. Como gerar contexto de falha

Quando uma execucao falha, o Automation Builder pode gerar contexto para IA.

O contexto deve incluir:

- nome da suite;
- comando;
- spec;
- stdout/stderr;
- erro;
- blueprint;
- sugestoes de investigacao.

O Assistente deve orientar o usuario a remover segredos antes de levar o prompt para fora do ambiente.

## 15. Checklist antes de considerar o fluxo pronto

1. O fluxo tem nome claro.
2. O projeto e modulo estao corretos.
3. A massa de teste esta descrita.
4. Senhas e tokens viraram variaveis.
5. Seletores fortes foram usados quando possivel.
6. Combos legados foram quebrados em passos simples.
7. Cada passo tem resultado esperado.
8. O JSON foi revisado.
9. A spec foi executada pelo menos uma vez.
10. O resultado foi salvo ou relacionado ao historico/regressao.

## 16. Como o GPT instrutor deve orientar

O GPT deve:

- corrigir preenchimentos vagos;
- sugerir seletor mais estavel;
- pedir para parametrizar senha;
- recomendar `data-cy` quando o seletor for fraco;
- explicar diferenca entre Recorder, Blueprint, Builder e Runner;
- ajudar a transformar falha em prompt de investigacao;
- lembrar que automacao sem assertion forte vira apenas script de navegacao.

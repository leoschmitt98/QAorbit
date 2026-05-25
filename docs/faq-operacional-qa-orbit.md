# FAQ Operacional do QA Orbit

Este FAQ serve como base rapida para um GPT instrutor responder duvidas comuns de usuarios do QA Orbit.

## 1. O que e o QA Orbit?

O QA Orbit e uma plataforma operacional de QA para registrar analises, demandas, evidencias, bugs, historico, blueprints, automacao Cypress, execucoes e checks tecnicos.

Ele nao e apenas um gerador de bugs. A ideia e transformar validacoes manuais em conhecimento reutilizavel para regressao, automacao e investigacao.

## 2. Qual aba usar em cada caso?

Use `Nova Analise` para validar chamado, bug reportado ou tarefa funcional.

Use `Historico de Fluxos` para retomar uma analise ou consultar fluxo salvo.

Use `Historico de Testes` para consultar memoria funcional e apoiar regressao.

Use `Bugs / Chamados` para documentar falha reproduzivel.

Use `Investigacao de Bug` para montar um prompt tecnico com endpoint, log, payload, camada suspeita e changelog.

Use `Projetos` para organizar projeto, local de teste e modulos.

Use `Demandas` para quebrar uma entrega em tarefas e cenarios.

Use `Base Funcional` para documentar regra ou fluxo funcional.

Use `Test Plans` para planejar cobertura, escopo e criterios.

Use `Blueprint de Automacao` para documentar um fluxo manual com passos e seletores.

Use `Smart Recorder` para capturar interacoes reais e exportar JSON tecnico.

Use `Automation Builder` para gerar preview de automacao, estruturar workspace, executar spec/bateria e gerar contexto de falha.

Use `QA Runner` para executar suites Cypress ja existentes em um workspace externo.

Use `Testes com Banco` para salvar consultas SQL de validacao, sempre somente leitura.

Use `Performance Smoke` para medir resposta inicial de endpoint ou fluxo HTTP com k6.

Use `Security Smoke` para checar baseline passivo de headers, body e sinais de exposicao.

## 3. Nova Analise ou Blueprint de Automacao?

Use `Nova Analise` quando o objetivo for validar um chamado.

Use `Blueprint de Automacao` quando o objetivo for documentar tecnicamente um fluxo para virar automacao.

Resumo:

- Nova Analise = validacao funcional;
- Blueprint de Automacao = documentacao tecnica;
- Smart Recorder = captura tecnica automatizada;
- Automation Builder = preview/execucao/diagnostico de automacao;
- QA Runner = execucao de suites Cypress externas.

## 4. Smart Recorder ou Blueprint manual?

Use `Smart Recorder` quando o sistema esta acessivel no navegador e o usuario consegue executar o fluxo real.

Use `Blueprint de Automacao` manual quando:

- o fluxo ainda esta sendo planejado;
- a captura nao pegou tudo;
- o sistema e legado e precisa de detalhe manual;
- o QA quer enriquecer regras de negocio e resultado esperado.

Os dois podem trabalhar juntos: grave no Smart Recorder, exporte JSON e use o Blueprint/Automation Builder para enriquecer e automatizar.

## 5. Automation Builder ou QA Runner?

Use `Automation Builder` quando voce esta criando, validando ou diagnosticando automacao a partir de blueprint.

Use `QA Runner` quando voce ja tem suites Cypress prontas e quer executa-las em lote para regressao.

Exemplo:

- Tenho JSON do Smart Recorder e quero gerar spec: `Automation Builder`.
- Tenho workspace Cypress pronto com specs: `QA Runner`.
- Uma execucao falhou e quero contexto para IA: `Automation Builder`.

## 6. Como o QA Runner encontra suites?

Ele tenta ler `qa-orbit.suites.json` no workspace. Se nao houver manifesto, faz scan em `cypress/e2e`.

O manifesto e recomendado porque permite nome, descricao, tags e parametros obrigatorios.

Exemplo simples:

```json
{
  "suites": [
    {
      "id": "login-admin",
      "name": "Login admin",
      "spec": "cypress/e2e/orbit/login-admin.cy.js",
      "description": "Valida login administrativo",
      "requiredParams": ["username", "password"],
      "tags": ["login", "regressao"]
    }
  ]
}
```

## 7. Posso rodar varias suites de uma vez?

Sim. O QA Runner permite marcar uma ou varias suites, inclusive por agrupamento de modulo, e executar em lote.

O resultado mostra:

- total de suites;
- aprovadas;
- reprovadas;
- duracao;
- log por spec;
- stdout e stderr.

## 8. O que e uma sugestao de regressao?

E um sinal de risco funcional com base em historico parecido.

Nao significa que o mesmo bug voltou. Significa que projeto, modulo, fluxo, esperado, obtido, impacto ou changelog indicam que algo ja validado pode ser afetado.

## 9. O que preciso preencher bem para regressao funcionar?

Campos mais importantes:

- projeto;
- modulo principal;
- area ou portal;
- fluxo/cenario;
- comportamento esperado;
- comportamento obtido ou relatado;
- modulos impactados;
- changelog do dev;
- criticidade;
- tags.

Campos vagos enfraquecem a sugestao.

## 10. Quando salvar no Historico de Testes?

Salve quando o teste tiver valor futuro:

- fluxo critico;
- regra importante;
- bug relevante;
- validacao recorrente;
- candidato a regressao;
- candidato a automacao.

Nao salve historico apenas para volume.

## 11. Como preencher um passo no Blueprint?

Um passo bom tem:

- titulo claro;
- acao;
- tela ou modulo;
- elemento;
- tipo do elemento;
- seletor manual ou HTML de referencia;
- valor, se houver;
- resultado esperado.

Exemplo:

```text
Titulo: Preencher senha
Acao: type
Elemento: Campo senha
Seletor: [data-cy='admin-password']
Valor: {{password}}
Resultado esperado: Campo preenchido com senha parametrizada
```

## 12. Posso colar HTML inteiro do DevTools?

Sim, no campo `HTML de referencia`. Ele ajuda a IA ou o QA a extrair id, name, classes, tipo, texto e contexto tecnico.

Se voce ja sabe o seletor correto, use `Seletor manual`.

## 13. Como lidar com combo legado?

Em sistemas legados, um combo pode nao ser um `<select>` real.

Normalmente e melhor separar:

1. clique para abrir o combo;
2. clique para selecionar a opcao pelo texto.

## 14. Como validar mensagem de sucesso?

Use uma acao de validacao/assertion.

Exemplo esperado em Cypress:

```js
cy.contains('Modelo salvo com sucesso').should('be.visible')
```

## 15. O QA Orbit gera Cypress sozinho?

Ele ajuda bastante, mas a responsabilidade depende do fluxo:

- `Blueprint de Automacao`: documenta o fluxo.
- `Smart Recorder`: captura e exporta JSON.
- `Automation Builder`: gera preview e estrutura artefatos.
- `QA Runner`: executa suites ja existentes.

O usuario ainda deve revisar seletores, variaveis, assertions e dados sensiveis.

## 16. Como usar Testes com Banco com seguranca?

Use apenas consultas de leitura. O QA Orbit bloqueia comandos perigosos e aceita inicialmente `SELECT` ou `WITH`.

Bom:

```sql
SELECT status, updated_at
FROM agendamentos
WHERE id = 123;
```

Ruim:

```sql
UPDATE agendamentos SET status = 'Aprovado';
```

O Assistente deve orientar o usuario a nunca alterar dados por essa aba.

## 17. Para que serve Performance Smoke?

Serve para obter um sinal inicial de performance de um endpoint ou fluxo HTTP.

Ele mede requisicoes, taxa de erro, duracao media, p95, p99 e throughput. Nao substitui teste de carga completo, teste de stress ou analise de capacidade.

## 18. Para que serve Security Smoke?

Serve para um baseline passivo de seguranca HTTP.

Ele pode apontar ausencia de headers, exposicao de erro, source maps, metodos adicionais e sinais de dados sensiveis. Nao e pentest e nao faz ataque ativo.

## 19. Como usar Investigacao de Bug?

Preencha:

- titulo do bug;
- camada suspeita;
- endpoint ou URL sem token;
- payload/resposta;
- erro ou log;
- esperado e obtido;
- changelog do dev;
- arquivos suspeitos.

Depois copie o prompt para IA/Codex investigar no repositorio.

## 20. O que o GPT instrutor deve evitar?

O GPT deve evitar:

- pedir senha real;
- aceitar token em URL;
- inventar funcionalidade;
- chamar roadmap de recurso atual;
- sugerir SQL de escrita em Testes com Banco;
- tratar Performance Smoke como teste de carga completo;
- tratar Security Smoke como pentest;
- sugerir seletor fragil sem avisar o risco.

## 21. Resposta curta para usuario novo

Comece por `Projetos`, depois registre a validacao em `Nova Analise`, anexe `Evidencias` e salve no `Historico de Testes` se tiver valor de regressao. Se o fluxo puder virar automacao, use `Smart Recorder` para capturar, `Automation Builder` para gerar/validar artefatos e `QA Runner` para executar suites Cypress.

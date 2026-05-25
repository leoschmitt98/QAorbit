# Guia de Regressao do QA Orbit

Este documento explica como o QA Orbit usa historico, bugs, blueprints, suites Cypress e checks tecnicos para apoiar regressao.

## 1. O que significa regressao no QA Orbit

Regressao significa:

```text
Existe historico funcional ou tecnico parecido para indicar que uma mudanca pode impactar algo ja validado.
```

Nao significa que o mesmo bug voltou. Significa que ha risco de impacto e vale revalidar.

## 2. Fontes que alimentam regressao

O QA Orbit pode usar como memoria:

- Nova Analise;
- Historico de Fluxos;
- Historico de Testes;
- Bugs / Chamados;
- Demandas e cenarios;
- Base Funcional;
- Test Plans;
- Blueprint de Automacao;
- Smart Recorder;
- Automation Builder;
- QA Runner;
- Testes com Banco;
- Performance Smoke;
- Security Smoke.

Quanto melhor o usuario registra contexto, melhor a sugestao de regressao.

## 3. O que o sistema compara

Sinais importantes:

- projeto;
- modulo principal;
- area ou portal;
- fluxo ou cenario;
- comportamento esperado;
- comportamento obtido;
- modulos impactados;
- changelog do dev;
- bug relacionado;
- criticidade;
- tags;
- spec Cypress relacionada;
- blueprint relacionado;
- consulta de banco relacionada;
- endpoint de performance ou seguranca.

## 4. Por que modulo sozinho nao basta

Dois chamados podem estar no mesmo modulo e nao ter risco de regressao relevante.

Exemplo:

- chamado 1: criar agendamento;
- chamado 2: alterar layout do calendario.

Mesmo modulo, mas riscos diferentes. O fluxo, comportamento e impacto precisam bater.

## 5. O que faz uma sugestao ser forte

Uma sugestao e mais forte quando combina sinais estruturais e funcionais.

Sinais estruturais:

- mesmo projeto;
- mesmo modulo;
- mesma area;
- mesmos endpoints;
- mesmos componentes;
- mesmos artefatos no changelog;
- mesma suite Cypress;
- mesma consulta de banco.

Sinais funcionais:

- fluxo parecido;
- regra de negocio parecida;
- comportamento esperado parecido;
- comportamento obtido parecido;
- historico de falha anterior;
- evidencia semelhante.

## 6. O que enfraquece a regressao

Enfraquece quando:

- o chamado esta generico;
- o fluxo nao foi descrito;
- comportamento esperado esta vazio;
- comportamento obtido e "deu erro";
- modulo impactado nao foi marcado;
- changelog nao diz o que mudou;
- evidencia nao tem legenda;
- bug nao tem passos;
- spec Cypress nao esta relacionada;
- blueprint nao tem resultado esperado.

## 7. Como escrever melhor o fluxo

Evite:

```text
Erro no agendamento
```

Prefira:

```text
Criacao de agendamento nao confirma horario disponivel para usuario admin
```

## 8. Como escrever comportamento esperado

Evite:

```text
Deve funcionar
```

Prefira:

```text
Ao salvar um agendamento com data futura e servico disponivel, o sistema deve criar o registro, exibir mensagem de sucesso e listar o agendamento com status Confirmado.
```

## 9. Como escrever comportamento obtido

Evite:

```text
Falhou
```

Prefira:

```text
Ao clicar em Salvar, a tela permanece carregando e nao cria registro na tabela de agendamentos. O console mostra erro 500 no endpoint POST /api/agendamentos.
```

## 10. Como o changelog ajuda

O changelog ajuda a conectar mudanca tecnica com risco funcional.

Bom exemplo:

```text
Alterados:
- src/pages/schedule-page.tsx
- backend/src/routes/agendamentos.js
- backend/src/services/availability-service.js
- scripts/sql/agendamento-status.sql
```

Com isso, o QA pode sugerir regressao em:

- criacao de agendamento;
- consulta de disponibilidade;
- status no banco;
- suite Cypress relacionada;
- Performance Smoke do endpoint;
- Security Smoke se houve mudanca em contrato/headers.

## 11. Quando salvar historico para regressao

Salve quando o fluxo:

- representa regra relevante;
- cobre caminho critico;
- ja falhou antes;
- impacta cliente;
- sera repetido em release futura;
- pode virar automacao;
- tem consulta de banco util;
- tem endpoint que merece smoke.

Nao salve historico inutil apenas para aumentar volume.

## 12. Regressao manual

Use quando:

- o fluxo e instavel para automacao;
- o sistema legado dificulta seletores;
- ainda nao ha spec Cypress;
- a validacao exige julgamento humano.

O historico deve virar checklist claro.

## 13. Regressao automatizada

Use quando:

- ha spec Cypress pronta;
- seletores sao confiaveis;
- dados sao parametrizados;
- a suite roda pelo QA Runner;
- o resultado pode ser repetido entre ambientes.

O Assistente deve recomendar:

- evitar senha hardcoded;
- usar `qa-orbit.suites.json`;
- rodar suite isolada antes de lote;
- analisar stdout/stderr quando falhar;
- gerar contexto de falha no Automation Builder.

## 14. Regressao com Testes com Banco

Use quando a mudanca pode afetar persistencia, status, permissao ou integridade.

Exemplos:

- confirmar registro criado;
- verificar status alterado;
- contar registros afetados;
- validar permissao de usuario;
- conferir relacionamento entre tabelas.

Regra obrigatoria: somente leitura com `SELECT` ou `WITH`.

## 15. Regressao com Performance Smoke

Use quando a mudanca pode afetar tempo de resposta ou estabilidade inicial de endpoint.

Bom para:

- endpoint alterado;
- fluxo critico lento;
- suspeita de regressao de performance;
- comparacao rapida entre antes/depois.

Nao confundir com teste de carga completo.

## 16. Regressao com Security Smoke

Use quando a mudanca pode afetar exposicao HTTP, headers, proxy, cookies, erros ou arquivos publicados.

Bom para:

- nova rota publica;
- alteracao de gateway/proxy;
- login/autenticacao;
- deploy de frontend;
- endpoints que retornam erro tecnico;
- suspeita de dado sensivel exposto.

Nao confundir com pentest.

## 17. Regressao apos bug

Quando um bug e corrigido, o QA deve:

1. revalidar o caso que falhou;
2. validar pelo menos um caminho feliz relacionado;
3. conferir historico semelhante;
4. rodar suite Cypress se existir;
5. verificar banco se a falha afetou persistencia;
6. rodar smoke tecnico se a falha envolveu endpoint, performance ou exposicao.

## 18. Checklist pratico para o usuario

1. Projeto correto.
2. Modulo correto.
3. Fluxo bem descrito.
4. Esperado e obtido separados.
5. Evidencia anexada.
6. Changelog informado.
7. Modulos impactados marcados.
8. Historico consultado.
9. Bug vinculado, se houver.
10. Blueprint ou spec relacionada, se existir.
11. Consulta de banco relacionada, se necessario.
12. Smoke tecnico relacionado, se fizer sentido.

## 19. Como o GPT instrutor deve responder sobre regressao

O GPT deve:

- explicar que regressao e risco, nao certeza;
- apontar campos fracos;
- sugerir texto melhor para fluxo, esperado e obtido;
- recomendar historico relevante;
- sugerir suite Cypress quando existir;
- sugerir Testes com Banco quando ha persistencia;
- sugerir Performance Smoke quando ha risco de tempo de resposta;
- sugerir Security Smoke quando ha risco de exposicao;
- diferenciar validacao manual, automatizada e tecnica.

## 20. Frases uteis para o GPT instrutor

- `Esse chamado ainda esta fraco para regressao porque o comportamento obtido esta generico.`
- `Mesmo modulo nao garante mesma regressao; precisamos comparar o fluxo funcional.`
- `Como houve alteracao em endpoint, vale rodar a suite Cypress e um Performance Smoke simples.`
- `Como a correcao mexe em persistencia, vale criar uma consulta de leitura em Testes com Banco.`
- `Esse achado de Security Smoke nao e pentest, mas e um bom sinal para investigar headers ou proxy.`
- `Se a suite falhar, gere contexto no Automation Builder antes de pedir ajuda para IA.`

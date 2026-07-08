# Documento Tecnico de Arquitetura - QA Orbit

## 1. Introducao

O QA Orbit e uma plataforma local para apoio ao gerenciamento, documentacao e automacao de testes de software. A partir da analise do codigo-fonte, a solucao organiza projetos, modulos, chamados, demandas, bugs, evidencias, planos de teste, historico funcional, documentos funcionais, exploracao de banco de dados, testes com banco, analises tecnicas e execucoes de automacao.

Este documento descreve a arquitetura e as tecnologias efetivamente identificadas no projeto. As informacoes foram extraidas de arquivos de configuracao, codigo-fonte, rotas de backend, componentes de frontend, scripts SQL e exemplos presentes no repositorio. Quando uma capacidade nao pode ser comprovada pelo codigo, ela e indicada explicitamente como nao comprovada ou nao implementada.

## 2. Escopo da analise

A analise considerou principalmente os seguintes artefatos:

- `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js` e `postcss.config.js`;
- `backend/src/server.js`, `backend/src/db.js` e rotas em `backend/src/routes`;
- modulos de automacao em `backend/src/automation`;
- aplicacao React em `src/app`, `src/pages`, `src/components`, `src/services`, `src/hooks` e `src/types`;
- schema relacional em `scripts/sql/qa-orbit-schema.sql`;
- exemplos de automacao em `examples/cypress-qa-orbit-runner` e `examples/qa-runner-workspace-template`;
- documentacao existente em `README.md` e arquivos de `docs`.

O arquivo `.env` real nao foi usado como fonte de conteudo sensivel. A analise de variaveis de ambiente considerou `.env.example`, o codigo e o README.

## 3. Visao geral da arquitetura

O projeto possui arquitetura full-stack local, composta por:

- frontend SPA em React, TypeScript e Vite;
- backend HTTP em Node.js com Express;
- banco de dados SQL Server acessado pelo pacote `mssql` e, em um modo especifico, por `sqlcmd`;
- armazenamento fisico local em pasta `storage` para arquivos, evidencias, quadros e documentos;
- exemplos e workspaces externos para automacao Cypress;
- geradores e runners para automacao web com Cypress, Playwright e Selenium.

A comunicacao entre frontend e backend ocorre por chamadas HTTP para rotas `/api`. Em desenvolvimento, o Vite encaminha `/api` e `/storage` para o backend em `http://localhost:3001`, conforme `vite.config.ts`.

Fluxo arquitetural resumido:

1. O usuario acessa a SPA React pelo navegador.
2. O frontend autentica o usuario por `/api/auth/login`.
3. O backend cria um cookie de sessao HTTP-only.
4. As rotas protegidas passam pelo middleware `requireAuth`.
5. O backend consulta e persiste dados no SQL Server.
6. Arquivos maiores sao gravados no filesystem local, em `storage`.
7. Modulos de automacao podem gerar codigo, estruturar workspaces e executar comandos externos de teste.

## 4. Tecnologias identificadas

### 4.1 Frontend

As tecnologias comprovadas no frontend sao:

- React `18.3.1`;
- React DOM `18.3.1`;
- TypeScript `~5.9.3`;
- Vite `^8.0.1`;
- `@vitejs/plugin-react`;
- React Router DOM `^6.30.2`;
- TanStack React Query `^5.96.2`;
- Tailwind CSS `^3.4.17`;
- PostCSS e Autoprefixer;
- `lucide-react` para icones;
- `clsx` e `tailwind-merge` para composicao de classes;
- `docx` para geracao de arquivos Word no frontend;
- `gifuct-js`, presente como dependencia.

O frontend e uma SPA baseada em `createBrowserRouter`, com rotas protegidas por autenticacao. A aplicacao principal e renderizada no `AppShell`, que inclui barra lateral, barra superior e area principal com `Outlet`.

### 4.2 Backend

As tecnologias comprovadas no backend sao:

- Node.js em modo ES Modules, indicado por `"type": "module"`;
- Express `^5.2.1`;
- `dotenv` para variaveis de ambiente;
- `mssql` para conexao com SQL Server;
- APIs nativas de Node.js, como `crypto`, `fs/promises`, `path`, `child_process`, `os` e `url`.

O backend e iniciado por `backend/src/server.js`, escutando a porta definida em `API_PORT` ou, por padrao, `3001`.

### 4.3 Banco de dados

O banco de dados comprovado e SQL Server. O codigo usa:

- pacote `mssql` para conexao por usuario e senha;
- `sqlcmd` para modo de conexao confiavel quando `DB_TRUSTED_CONNECTION=true` e nao ha `DB_USER`;
- script SQL em `scripts/sql/qa-orbit-schema.sql`;
- comandos `CREATE TABLE`, `ALTER TABLE`, `CREATE INDEX`, constraints e chaves estrangeiras.

Nao foi identificado ORM como Prisma, TypeORM, Sequelize ou Entity Framework. O backend utiliza SQL escrito manualmente, com parametros via `request.input` quando usa `mssql`.

### 4.4 Automacao e ferramentas externas

O projeto possui suporte comprovado para:

- geracao de codigo Cypress;
- geracao de codigo Playwright;
- geracao de codigo Selenium;
- execucao de Cypress, Playwright e Selenium por processos externos;
- leitura de artefatos de execucao, como screenshots, videos, traces e reports;
- execucao de smoke de performance via `k6`, desde que o binario esteja instalado no ambiente;
- smoke passivo de seguranca usando `fetch` no backend;
- exemplos de projeto Cypress em `examples`.

Importante: Cypress, Playwright, Selenium e k6 aparecem como ferramentas executadas ou geradas, mas nao sao dependencias principais instaladas no `package.json` raiz, exceto pelos exemplos Cypress em `examples`.

## 5. Estrutura do projeto

A estrutura principal identificada e:

- `src`: codigo da aplicacao frontend;
- `backend/src`: servidor, rotas, bibliotecas e automacao backend;
- `scripts/sql`: script de criacao e evolucao do schema SQL Server;
- `scripts`: scripts auxiliares de seed;
- `storage`: diretorio local para persistencia de arquivos;
- `docs`: documentacao operacional existente;
- `examples`: exemplos de workspaces Cypress;
- `public`: assets publicos, como favicon e icones;
- `dist`: saida de build, quando gerada.

Essa separacao indica uma arquitetura de frontend e backend no mesmo repositorio, mas com responsabilidades separadas.

## 6. Arquitetura do frontend

### 6.1 Organizacao

O frontend esta organizado em:

- `src/app`: configuracao geral da aplicacao, providers e roteamento;
- `src/pages`: paginas de negocio;
- `src/components`: componentes reutilizaveis, incluindo UI, navegacao, componentes compartilhados, labs e SQL quality;
- `src/services`: clientes HTTP e funcoes de integracao com backend;
- `src/hooks`: hooks de autenticacao, escopo de projeto e escopo de workspace;
- `src/types`: tipos TypeScript de dominio;
- `src/utils`: utilitarios de formatacao, seletores, exportacao e assistencia.

### 6.2 Roteamento

O roteamento usa `react-router-dom` com `createBrowserRouter`. A rota `/login` e publica. As demais rotas ficam sob o componente `ProtectedApp`, que consulta `useAuth` e redireciona usuarios nao autenticados para `/login`.

Entre as paginas mapeadas estao:

- dashboard;
- labs;
- central de agentes;
- nova analise;
- automation blueprint;
- automation builder;
- smart recorder;
- QA runner;
- database explorer;
- database tests;
- SQL quality analyzer;
- performance smoke;
- security smoke;
- historico de fluxos;
- historico de testes;
- projetos;
- demandas;
- base funcional;
- planos de teste;
- bugs;
- execucoes;
- evidencias;
- relatorios;
- configuracoes.

### 6.3 Estado e dados

O projeto usa TanStack React Query com `staleTime` de 5 minutos e `refetchOnWindowFocus=false`. Isso indica uma estrategia de cache client-side para dados remotos.

Tambem ha uso de `localStorage` e `sessionStorage` para preferencias e rascunhos, como:

- estado da sidebar;
- escopo de projeto;
- escopo de workspace;
- rascunho de blueprint de automacao;
- rascunho do Smart Recorder;
- handoff de falhas do QA Runner;
- dados temporarios de laboratorio.

### 6.4 Interface e design system

O frontend utiliza Tailwind CSS com tema customizado em tons escuros. Ha componentes de UI locais, como `Button`, `Card`, `Input`, `Badge`, `StatusBadge`, `ProgressBar`, `StatCard`, `SectionHeader`, `GlowButton` e `QuickTutorial`.

Nao foi identificado uso de biblioteca externa de componentes pronta, como Material UI, Ant Design ou Chakra UI. O design system parece ser implementado localmente sobre Tailwind CSS.

## 7. Arquitetura do backend

### 7.1 Servidor Express

O servidor e criado em `backend/src/server.js`. Ele configura:

- `express.json({ limit: '50mb' })`;
- `trust proxy`;
- health check em `/api/health`;
- rotas de autenticacao em `/api/auth`;
- servico estatico protegido em `/storage`;
- middleware global de autenticacao para `/api`;
- registro das rotas de dominio.

Rotas protegidas sao registradas apos `app.use('/api', requireAuth)`, com excecao de autenticacao e do endpoint de captura do Smart Recorder.

### 7.2 Rotas principais

Foram identificadas rotas para:

- projetos;
- portais de projeto;
- modulos;
- areas;
- chamados;
- demandas;
- documentos funcionais;
- planos de teste;
- bugs;
- evidencias;
- historico de testes;
- quadros;
- Cypress Builder;
- Automation Builder;
- QA Runner;
- Database Explorer;
- Database Tests;
- SQL Quality Analyzer;
- Smart Recorder;
- Performance Smoke;
- Security Smoke.

O padrao predominante e API REST com metodos `GET`, `POST`, `PUT`, `PATCH` e `DELETE`.

### 7.3 Conexao com SQL Server

O modulo `backend/src/db.js` centraliza a conexao. Ele:

- le variaveis `DB_SERVER`, `DB_INSTANCE`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD`, `DB_PORT`, `DB_ENCRYPT`, `DB_TRUST_SERVER_CERTIFICATE` e `DB_TRUSTED_CONNECTION`;
- cria pool de conexoes com minimo 0, maximo 5 e timeout de ociosidade de 30 segundos;
- suporta instancia nomeada;
- usa `sqlcmd` para consultas JSON em modo trusted connection;
- exporta `getPool`, `createRequest`, `queryTrustedJson`, `executeTrustedJson`, `closePool` e `sql`.

### 7.4 Persistencia hibrida

O projeto utiliza persistencia hibrida:

- SQL Server para dados estruturados, relacoes, historicos, usuarios, planos, bugs, demandas e execucoes;
- filesystem local em `storage` para arquivos, documentos, evidencias e quadros;
- arquivos JSON locais em alguns pontos de compatibilidade ou fallback.

Essa decisao aparece no script SQL, no README e em rotas como `documentos-funcionais.js`, `quadros.js` e `legacy-storage.js`.

## 8. Modelo de dados

O schema SQL cria ou evolui varias tabelas. As principais familias identificadas sao:

- catalogo: `Projetos`, `Areas`, `Modulos`, `ProjetoPortais`;
- usuarios: `UsuariosQaOrbit`;
- documentos: `DocumentosFuncionais`;
- chamados e fluxo de atendimento: `Chamados`, `ChamadoAnexosSuporte`, `ChamadoProblemas`, `ChamadoRetestes`, `ChamadoRetesteQuadros`, `ChamadoRetestePassos`, `ChamadoRetestePassoQuadros`, `ChamadoCenariosComplementares`, `ChamadoClassificacoes`, `ChamadoClassificacaoModulosImpactados`, `ChamadoDocumentosSelecionadosPrompt`;
- bugs: `Bugs`, `BugPassosReproducao`, `BugQuadros`;
- historico: `HistoricoTestes`, `HistoricoTesteModulosImpactados`, `HistoricoTesteTags`, `HistoricoTesteQuadros`, `HistoricoRelacionamentos`;
- prompts: `ChamadoPromptsIA`, `BugPromptsIA`;
- planos de teste: `TestPlans`, `TestPlanSteps`;
- demandas: `Demandas`, `DemandaTarefas`, `DemandaCenarios`, `DemandaCenarioEvidencias`;
- Smart Recorder: `SmartRecorderSessions`, `SmartRecorderSteps`;
- automacao: `AutomationRuns`, `AutomationRunItems`, `AutomationArtifacts`;
- Database Explorer: `database_schemas`, `database_tables`, `database_columns`, `database_relationships`, `database_imports`;
- SQL Quality Analyzer: `SqlQualityAnalyses`, `SqlQualityQueries`, `SqlQualityFindings`, `SqlQualityComparisons`, `SqlQualityCaptureSessions`;
- testes com banco: a tabela `DatabaseTests` e criada dinamicamente pela rota `database-tests.js`, embora nao apareca na lista principal do script base analisado.

O schema define chaves primarias, chaves estrangeiras, indices, constraints de valor padrao e estrategias de criacao condicional. Isso sugere que o script tambem cumpre papel de migracao incremental simples.

## 9. Autenticacao e autorizacao

### 9.1 Sessao

A autenticacao e implementada no proprio backend, sem biblioteca externa de autenticacao. O modulo `backend/src/lib/auth.js` usa:

- hash de senha com `crypto.pbkdf2Sync`;
- salt aleatorio;
- HMAC SHA-256 para assinatura de token de sessao;
- cookie `qa_orbit_session`;
- `HttpOnly`;
- `SameSite=Lax`;
- `Secure` apenas quando `NODE_ENV=production`;
- TTL de sessao de 12 horas.

O backend cria usuario inicial automaticamente quando `AUTH_BOOTSTRAP_EMAIL` e `AUTH_BOOTSTRAP_PASSWORD` estao configurados e a tabela de usuarios esta vazia.

### 9.2 Perfis

Os perfis observados no codigo sao:

- `qa`;
- `lead`;
- `manager`;
- `admin`.

Usuarios com `admin`, `lead` ou `manager` recebem `canViewAll=true`. Esse campo e usado para escopos de visualizacao e acesso a registros. A gestao de usuarios e restrita a sessoes com `canViewAll`.

### 9.3 Escopo de workspace

O backend possui funcoes `resolveWorkspaceScope` e `canAccessOwnedRecord`. Elas limitam acesso a registros do proprio usuario quando o usuario nao possui permissao ampla. Esse comportamento aparece em modulos como Smart Recorder e Database Tests.

## 10. Modulos funcionais

### 10.1 Projetos, portais, modulos e areas

Esses modulos compoem o catalogo de organizacao da plataforma. Projetos agrupam modulos e portais. Areas classificam contextos funcionais, como "App web", "Checkout", "API publica" e "Painel admin", inseridos pelo script SQL quando ausentes.

### 10.2 Chamados e fluxo de analise

O projeto possui suporte a chamados com dados de problema, ambiente, versao, origem, base de referencia, acesso, empresa, unidade, branch, changelog, documento base, progresso e status de ciclo de vida.

O frontend inclui paginas e componentes para estruturar problema, contexto de ticket, evidencias, reteste, cenarios complementares, historico relacionado e prompts.

### 10.3 Bugs

O modulo de bugs possui persistencia propria, relacao opcional com chamado, severidade, prioridade, status, contexto de projeto/modulo/area, passos de reproducao e quadros de evidencia. Tambem ha exportacao DOCX para bugs.

### 10.4 Demandas

Demandas possuem tarefas, cenarios e evidencias associadas. O backend implementa CRUD de demandas, tarefas, cenarios, evidencias e quadros, alem de exportacao DOCX de cenarios.

### 10.5 Documentos funcionais

Documentos funcionais sao salvos com metadados no banco e arquivo fisico em `storage/documentos-funcionais`. A rota tambem possui fallback para arquivo `records.json`, indicando suporte legado ou modo sem banco em alguns trechos.

### 10.6 Planos de teste

O modulo de planos de teste possui tabela `TestPlans` e passos em `TestPlanSteps`. O backend permite listar, criar, atualizar, adicionar passos, editar passos, remover passos e finalizar planos.

### 10.7 Historico de testes

O historico de testes registra cenarios, resultados, criticidade, automacao associada, tags, modulos impactados e quadros. Tambem ha busca de historicos relacionados, usada para apoiar regressao e reutilizacao de conhecimento.

### 10.8 Evidencias e quadros

O projeto diferencia evidencias e quadros capturados. Quadros sao imagens PNG em base64 gravadas no filesystem. Metadados sao salvos em JSON local e, em alguns modulos, tambem vinculados ao banco.

O backend disponibiliza `/storage` como estatico protegido por autenticacao.

## 11. Modulos de automacao

### 11.1 Automation Blueprint

No frontend, a pagina de blueprint permite estruturar passos de automacao com:

- contexto do fluxo;
- acoes;
- seletores;
- HTML de referencia;
- valores digitados;
- resultado esperado;
- imagens;
- exportacao JSON, Markdown e DOCX.

A geracao de DOCX usa a biblioteca `docx` no navegador.

### 11.2 Smart Recorder

O Smart Recorder permite criar sessoes de gravacao, capturar interacoes de uma aplicacao alvo e transformar os eventos em passos estruturados.

O endpoint publico de captura e registrado antes do middleware de autenticacao, mas exige token de captura. O token:

- e gerado por sessao;
- fica salvo em `SmartRecorderSessions`;
- precisa ser enviado no header `X-QA-Orbit-Recorder-Token` ou query string;
- e aceito apenas com sessao em status `recording`;
- precisa estar dentro do prazo de expiracao.

Eventos suportados no codigo incluem `click`, `type`, `select`, `check`, `uncheck` e `submit`. O modulo sanitiza valores sensiveis e usa heuristicas para escolha de seletores.

### 11.3 Cypress Builder

O Cypress Builder e uma rota especifica para geracao de preview Cypress e contexto de falha. Internamente, ele chama o mesmo mecanismo do Automation Builder, fixando opcoes como:

- framework `cypress`;
- tipo `web-e2e`;
- linguagem `javascript`;
- padrao `simple`.

### 11.4 Automation Builder

O Automation Builder trabalha com um blueprint neutro e consegue:

- normalizar blueprint;
- gerar automacao por framework;
- criar estrutura de workspace;
- executar automacao;
- executar baterias;
- gerar contexto de falha;
- listar historico de execucoes;
- carregar itens e artefatos de execucao.

Os frameworks comprovados no codigo sao Cypress, Playwright e Selenium.

### 11.5 Geradores

Os geradores ficam em `backend/src/automation/generators`:

- `cypress-generator.js`;
- `playwright-generator.js`;
- `selenium-generator.js`;
- `index.js`.

O roteador escolhe o gerador conforme `blueprint.framework`.

### 11.6 Execucao de automacoes

O motor de execucao usa `child_process.spawn`. Ele:

- valida `workingDir`;
- bloqueia padroes perigosos de comando;
- monta comandos especificos por framework;
- executa o processo no workspace;
- coleta stdout e stderr;
- coleta artefatos;
- normaliza resultado;
- salva historico em banco.

Padroes bloqueados incluem comandos como `rm -rf`, `del /s`, `format`, `shutdown`, `powershell`, pipes, `&&`, `;`, `curl | sh` e `wget | sh`.

O workspace precisa estar dentro de raizes consideradas seguras: diretório atual do projeto, `storage`, `QA_ORBIT_AUTOMATION_WORKSPACE_ROOT` ou `QA_ORBIT_RUNNER_WORKSPACE_ROOT`.

### 11.7 Historico de automacao

Execucoes sao persistidas em:

- `AutomationRuns`;
- `AutomationRunItems`;
- `AutomationArtifacts`.

O codigo possui funcoes para salvar execucao unica, salvar bateria, listar runs, obter run, listar itens e montar contexto de falha a partir de uma execucao salva.

### 11.8 QA Runner

O QA Runner aponta para um workspace Cypress externo. Ele:

- valida o caminho do workspace;
- procura manifesto `qa-orbit.suites.json`;
- se nao houver manifesto, escaneia specs em `cypress/e2e`;
- executa suites Cypress com `cypress run --spec`;
- permite execucao individual ou em lote;
- passa variaveis como `CYPRESS_username`, `CYPRESS_password` e parametros extras.

O QA Runner e especifico para Cypress, diferente do Automation Builder que tem suporte a multiplos frameworks.

## 12. Modulos tecnicos

### 12.1 Database Explorer

O Database Explorer cataloga metadados de banco. Ele cria e usa tabelas para schemas, tabelas, colunas, relacionamentos e importacoes. O modulo permite:

- importar JSON de estrutura;
- listar schemas;
- consultar detalhes de tabelas;
- buscar objetos por texto;
- gerar SELECTs basicos por query builder;
- responder perguntas simples por heuristicas.

Nao foi identificado uso de inteligencia artificial externa nesse modulo. As respostas sao baseadas em regras e dados importados.

### 12.2 Database Tests

Database Tests permite registrar testes ligados a consultas SQL. O codigo contem validacao para permitir inicialmente apenas consultas de leitura, aceitando comandos que comecem com `SELECT` ou `WITH` e bloqueando comandos como `UPDATE`, `DELETE`, `DROP`, `TRUNCATE`, `ALTER`, `INSERT`, `EXEC`, `MERGE` e `CREATE`.

Esse modulo persiste nome, cenario, objetivo, ambiente, consulta SQL, resultado esperado, resultado obtido, status e observacoes.

### 12.3 SQL Quality Analyzer

O SQL Quality Analyzer processa SQL capturado e metricas. O modulo:

- divide statements SQL;
- normaliza consultas;
- classifica tipo de query;
- extrai objetos;
- analisa comparacoes de campos;
- compara tipos esperados com valores detectados;
- classifica risco;
- compara analises entre master e hotfix;
- persiste analises, queries, findings, comparacoes e sessoes de captura.

Os achados incluem, por exemplo, numero comparado como texto, texto sem aspas, data ambigua, BIT como texto, LIKE em campo nao textual e writes em SELECT.

### 12.4 Performance Smoke

O Performance Smoke gera temporariamente um script k6 e executa o binario `k6` por processo externo. O modulo:

- recebe URL, metodo, headers, payload, VUs, duracao e ramp-up;
- limita duracao e usuarios virtuais;
- gera script k6;
- executa `k6 run --summary-export`;
- interpreta metricas como requests, taxa de erro, duracao media, p95, p99, requests/s e VUs;
- gera um prompt textual para analise posterior.

O k6 precisa existir no ambiente. Caso contrario, o backend retorna erro informando que o k6 nao foi encontrado.

### 12.5 Security Smoke

O Security Smoke executa uma verificacao passiva de seguranca. Ele usa `fetch` para acessar a URL alvo e examina:

- uso de HTTPS;
- headers de seguranca;
- cookies;
- CORS;
- indicios de stack trace ou dados sensiveis no corpo da resposta;
- scripts inline;
- recursos externos;
- `robots.txt`;
- `security.txt`;
- respostas `OPTIONS` e `HEAD`;
- manifesto e favicon.

O modulo nao realiza testes destrutivos. Ele gera achados com severidade, evidencia, recomendacao, impacto, explicacao para QA, prioridade pratica e camadas provaveis de investigacao.

## 13. Geracao de documentos e artefatos

O projeto usa a biblioteca `docx` para gerar documentos Word em diferentes fluxos, como:

- exportacao de blueprint de automacao;
- exportacao de bug;
- exportacao de demandas/cenarios;
- exportacao de evidencias.

Tambem ha exportacoes em JSON e Markdown no frontend.

Arquivos e imagens sao persistidos principalmente no filesystem local, dentro de `storage`, com URLs servidas pelo backend em `/storage`.

## 14. Seguranca identificada no codigo

Mecanismos de seguranca comprovados:

- autenticacao por cookie HTTP-only;
- assinatura HMAC do token de sessao;
- expiracao de sessao;
- hash de senha com PBKDF2 e salt;
- escopo por usuario em registros;
- restricao de rotas por `requireAuth`;
- restricao de gestao de usuarios a perfis com `canViewAll`;
- sanitizacao de nomes de arquivos e segmentos de caminho;
- bloqueio de comandos perigosos na automacao;
- restricao de workspaces de automacao a raizes seguras;
- mascaramento de dados sensiveis em logs;
- validacao read-only em testes SQL;
- token de captura no Smart Recorder;
- limite de tamanho para JSON do Express em 50 MB.

Pontos de atencao:

- o cookie `Secure` so e adicionado quando `NODE_ENV=production`;
- o endpoint de captura do Smart Recorder permite CORS `*`, mas exige token de sessao de captura;
- nao foi identificado middleware externo de seguranca como Helmet;
- nao foi identificado rate limiting;
- nao foi identificada protecao CSRF explicita alem de `SameSite=Lax`;
- a gestao de permissoes e simples, baseada em perfis e escopo, nao em matriz granular de permissoes por funcionalidade.

## 15. Configuracao e execucao local

Scripts disponiveis em `package.json`:

- `npm run dev`: inicia o frontend Vite;
- `npm run backend`: inicia o backend Node;
- `npm run dev:backend`: inicia o backend com `node --watch`;
- `npm run build`: executa `tsc` e `vite build`;
- `npm run preview`: preview do build Vite;
- `npm run seed:demo`: executa seed demo;
- `npm run seed:history`: executa script PowerShell de historico.

Variaveis relevantes:

- `DB_SERVER`;
- `DB_INSTANCE`;
- `DB_DATABASE`;
- `DB_USER`;
- `DB_PASSWORD`;
- `DB_PORT`;
- `DB_ENCRYPT`;
- `DB_TRUST_SERVER_CERTIFICATE`;
- `DB_TRUSTED_CONNECTION`;
- `API_PORT`;
- `AUTH_SECRET`;
- `AUTH_BOOTSTRAP_EMAIL`;
- `AUTH_BOOTSTRAP_PASSWORD`;
- `AUTH_BOOTSTRAP_NAME`;
- `AUTH_BOOTSTRAP_ROLE`;
- `QA_ORBIT_AUTOMATION_WORKSPACE_ROOT`;
- `QA_ORBIT_RUNNER_WORKSPACE_ROOT`.

## 16. Qualidade, testes e validacoes do proprio projeto

Foi identificado script de build (`tsc && vite build`), mas nao foi identificado script de teste automatizado no `package.json` raiz. Tambem nao foram identificadas dependencias como Jest, Vitest ou Testing Library no projeto principal.

Existem exemplos Cypress em `examples`, mas eles parecem servir como templates/workspaces externos para execucao de automacao, nao como suite automatizada de teste do proprio QA Orbit.

Portanto, com base no codigo analisado, nao e possivel afirmar que o QA Orbit possui cobertura automatizada de testes para seus proprios componentes, rotas ou regras de negocio.

## 17. Integracao com inteligencia artificial

O codigo contem geracao de prompts, central de agentes e link externo para um assistente ChatGPT. Tambem existem tabelas e campos com nomes relacionados a prompts.

Entretanto, nao foi identificada integracao programatica com APIs externas de IA, como OpenAI, Anthropic, Gemini ou similares. Nao ha dependencias SDK de IA no `package.json`, nem chamadas HTTP para provedores de IA no backend.

Assim, a conclusao tecnica e:

- o QA Orbit gera contexto e prompts para uso manual em assistentes externos;
- o QA Orbit nao executa chamadas diretas a modelos de IA no codigo analisado;
- qualquer afirmacao de "IA embarcada" ou "analise automatica por modelo externo" nao pode ser comprovada pelo projeto atual.

## 18. Itens nao comprovados ou nao implementados

Com base no codigo analisado, nao foi possivel comprovar:

- deploy em nuvem;
- containerizacao com Docker;
- pipeline CI/CD;
- ambiente de producao configurado;
- integracao direta com OpenAI, ChatGPT API, Claude, Gemini ou outro provedor de IA;
- uso de ORM;
- testes automatizados do proprio QA Orbit;
- observabilidade com logs centralizados, tracing ou metricas de aplicacao;
- controle granular de permissoes por modulo;
- criptografia em repouso para arquivos em `storage`;
- upload para storage externo, como S3, Azure Blob ou Google Cloud Storage;
- suporte ativo a parser SQL de arquivo `.sql` no Database Explorer;
- mapa visual de relacionamentos do Database Explorer;
- Page Object e Gherkin ativos no Automation Builder;
- execucao ativa de automacao API, performance e security pelo Automation Builder generico.

Alguns desses itens aparecem como ideias, rotas preparadas ou capacidades futuras em documentacao, mas nao devem ser apresentados como funcionalidades implementadas quando a fonte exigida e o codigo atual.

## 19. Consideracoes arquiteturais

O QA Orbit apresenta uma arquitetura adequada para um projeto academico aplicado e para uso local por equipes de QA. A separacao entre frontend, backend, banco relacional e storage local e clara. O dominio da aplicacao e consistente com gestao de testes, documentacao de evidencias, historico funcional e apoio a automacao.

Os pontos mais fortes da arquitetura sao:

- organizacao modular das rotas backend;
- uso de TypeScript no frontend;
- schema SQL abrangente e relacional;
- mecanismos proprios de autenticacao e escopo;
- suporte pratico a automacao externa;
- geracao de documentos e evidencias;
- preocupacao com sanitizacao de logs e comandos;
- abordagem hibrida para persistir metadados no banco e arquivos no filesystem.

Os principais pontos de melhoria tecnica sao:

- adicionar testes automatizados do proprio sistema;
- formalizar migracoes de banco em ferramenta especifica ou scripts versionados por etapa;
- adicionar middleware de seguranca HTTP;
- avaliar rate limiting e protecao CSRF conforme o contexto de deploy;
- documentar estrategia de producao;
- revisar permissao granular por modulo;
- substituir fallbacks legados em JSON quando o banco for requisito obrigatorio;
- formalizar pipeline de qualidade com lint, testes e build.

## 20. Conclusao

O QA Orbit e uma aplicacao full-stack local voltada ao ciclo de QA, com funcionalidades de gestao de projetos, chamados, demandas, bugs, evidencias, planos de teste, historico, documentacao e automacao. A solucao utiliza React, TypeScript, Vite e Tailwind CSS no frontend; Node.js, Express e SQL Server no backend; e integra ferramentas externas de automacao por geracao e execucao controlada de comandos.

A arquitetura demonstra foco em rastreabilidade e operacionalizacao do trabalho de QA. O sistema nao se limita a armazenar registros: ele estrutura fluxos, evidencia execucoes, gera documentos, organiza historico e apoia a transicao entre teste manual e automacao.

Ao mesmo tempo, a analise do codigo indica limites importantes: nao ha integracao direta comprovada com APIs de IA, nao ha ORM, nao ha testes automatizados do proprio projeto identificados no `package.json`, e nao ha evidencias de deploy produtivo ou CI/CD. Essas limitacoes devem ser mantidas no documento academico para preservar precisao tecnica e evitar afirmacoes nao sustentadas pelo repositorio.

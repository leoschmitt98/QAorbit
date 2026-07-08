import fs from 'node:fs/promises'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { closePool, getPool } from '../backend/src/db.js'

const workspaceRoot = path.resolve(import.meta.dirname, '..')

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
  return Buffer.concat([length, typeBuffer, data, checksum])
}

async function writeDemoEvidence(filePath, accent, failed = false) {
  const width = 960
  const height = 540
  const pixels = Buffer.alloc((width * 4 + 1) * height)

  function paintRect(x, y, rectWidth, rectHeight, color) {
    for (let row = Math.max(0, y); row < Math.min(height, y + rectHeight); row += 1) {
      for (let column = Math.max(0, x); column < Math.min(width, x + rectWidth); column += 1) {
        const offset = row * (width * 4 + 1) + 1 + column * 4
        pixels[offset] = color[0]
        pixels[offset + 1] = color[1]
        pixels[offset + 2] = color[2]
        pixels[offset + 3] = 255
      }
    }
  }

  for (let row = 0; row < height; row += 1) {
    pixels[row * (width * 4 + 1)] = 0
  }

  paintRect(0, 0, width, height, [10, 15, 25])
  paintRect(0, 0, width, 56, [21, 29, 43])
  paintRect(0, 56, 190, height - 56, [15, 23, 36])
  paintRect(24, 18, 116, 20, accent)
  paintRect(215, 82, 700, 58, [27, 38, 54])
  paintRect(235, 101, 290, 18, [205, 215, 228])
  paintRect(215, 164, 330, 142, [24, 34, 49])
  paintRect(570, 164, 345, 142, [24, 34, 49])
  paintRect(235, 186, 150, 14, [148, 163, 184])
  paintRect(235, 216, 270, 12, [71, 85, 105])
  paintRect(235, 244, 220, 12, [71, 85, 105])
  paintRect(590, 186, 140, 14, [148, 163, 184])
  paintRect(590, 218, 285, 48, failed ? [122, 36, 48] : [20, 92, 76])
  paintRect(215, 330, 700, 164, [24, 34, 49])
  paintRect(235, 353, 190, 14, [148, 163, 184])
  paintRect(235, 385, 610, 13, [71, 85, 105])
  paintRect(235, 416, 540, 13, [71, 85, 105])
  paintRect(235, 447, 470, 13, accent)

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, png)
}

const ticketEvidence = [
  ['DEMO-CH-1001', 'evidencia-login-aprovado.png', [45, 212, 191], false],
  ['DEMO-CH-1002', 'evidencia-horario-corrigido.png', [56, 189, 248], false],
  ['DEMO-CH-1003', 'evidencia-duplicidade.png', [248, 113, 113], true],
  ['DEMO-CH-1004', 'evidencia-rbac-aprovado.png', [74, 222, 128], false],
  ['DEMO-CH-1005', 'evidencia-notificacao-pendente.png', [250, 204, 21], true],
]

for (const [ticketId, fileName, accent, failed] of ticketEvidence) {
  await writeDemoEvidence(path.join(workspaceRoot, 'storage', 'chamados', ticketId, 'quadros', fileName), accent, failed)
}

const bugEvidence = [
  ['DEMO-CH-1003', 'BUG-DEMO-001', 'bug-duplicidade.png', [248, 113, 113], true],
  ['DEMO-CH-1005', 'BUG-DEMO-002', 'bug-notificacao.png', [250, 204, 21], true],
  ['DEMO-CH-1001', 'BUG-DEMO-003', 'bug-login.png', [45, 212, 191], false],
  ['DEMO-CH-1002', 'BUG-DEMO-004', 'bug-fuso.png', [56, 189, 248], false],
]

for (const [ticketId, bugId, fileName, accent, failed] of bugEvidence) {
  const directory = path.join(workspaceRoot, 'storage', 'chamados', ticketId, 'bugs', bugId, 'quadros')
  await writeDemoEvidence(path.join(directory, fileName), accent, failed)
  await fs.writeFile(
    path.join(directory, 'metadata.json'),
    JSON.stringify(
      [
        {
          id: `${bugId}-${fileName}`,
          originalTicketId: ticketId,
          fileName,
          timestampLabel: 'print',
          description: failed ? 'Evidencia do comportamento incorreto reproduzido.' : 'Evidencia registrada durante o reteste.',
          persistedAt: new Date().toISOString(),
        },
      ],
      null,
      2,
    ),
    'utf-8',
  )
}

const pool = await getPool()

if (!pool) {
  throw new Error('O seed demonstrativo requer uma conexao SQL autenticada.')
}

const sql = `
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @userId NVARCHAR(120) = (SELECT TOP 1 UserId FROM dbo.UsuariosQaOrbit WHERE Ativo = 1 ORDER BY CreatedAt);
DECLARE @sheila INT = (SELECT TOP 1 Id FROM dbo.Projetos WHERE Nome = N'Sheila');
DECLARE @baseErp INT = (SELECT TOP 1 Id FROM dbo.Projetos WHERE Nome = N'Base ERP');

IF @sheila IS NULL
BEGIN
  INSERT INTO dbo.Projetos (Nome, Ativo) VALUES (N'Sheila', 1);
  SET @sheila = SCOPE_IDENTITY();
END;

IF @baseErp IS NULL
BEGIN
  INSERT INTO dbo.Projetos (Nome, Ativo) VALUES (N'Base ERP', 1);
  SET @baseErp = SCOPE_IDENTITY();
END;

IF NOT EXISTS (SELECT 1 FROM dbo.ProjetoPortais WHERE ProjetoId = @sheila AND Nome = N'Painel Administrativo')
  INSERT INTO dbo.ProjetoPortais (ProjetoId, Nome, Ativo) VALUES (@sheila, N'Painel Administrativo', 1);
IF NOT EXISTS (SELECT 1 FROM dbo.ProjetoPortais WHERE ProjetoId = @sheila AND Nome = N'Portal do Cliente')
  INSERT INTO dbo.ProjetoPortais (ProjetoId, Nome, Ativo) VALUES (@sheila, N'Portal do Cliente', 1);
IF NOT EXISTS (SELECT 1 FROM dbo.ProjetoPortais WHERE ProjetoId = @baseErp AND Nome = N'Backoffice ERP')
  INSERT INTO dbo.ProjetoPortais (ProjetoId, Nome, Ativo) VALUES (@baseErp, N'Backoffice ERP', 1);

DECLARE @adminPortal INT = (SELECT TOP 1 Id FROM dbo.ProjetoPortais WHERE ProjetoId = @sheila AND Nome = N'Painel Administrativo');
DECLARE @clientPortal INT = (SELECT TOP 1 Id FROM dbo.ProjetoPortais WHERE ProjetoId = @sheila AND Nome = N'Portal do Cliente');
DECLARE @erpPortal INT = (SELECT TOP 1 Id FROM dbo.ProjetoPortais WHERE ProjetoId = @baseErp AND Nome = N'Backoffice ERP');
DECLARE @login INT = (SELECT TOP 1 Id FROM dbo.Modulos WHERE ProjetoId = @sheila AND Nome = N'Login');
DECLARE @booking INT = (SELECT TOP 1 Id FROM dbo.Modulos WHERE ProjetoId = @sheila AND Nome = N'Agendamento');
DECLARE @serviceBooking INT = (SELECT TOP 1 Id FROM dbo.Modulos WHERE ProjetoId = @sheila AND Nome = N'Agendamento de serviço');
DECLARE @permissions INT = (SELECT TOP 1 Id FROM dbo.Modulos WHERE ProjetoId = @baseErp);
DECLARE @appArea INT = (SELECT TOP 1 Id FROM dbo.Areas WHERE Nome = N'App web');
DECLARE @adminArea INT = (SELECT TOP 1 Id FROM dbo.Areas WHERE Nome = N'Painel admin');

UPDATE dbo.Modulos SET PortalId = @clientPortal WHERE Id IN (@login, @booking);
UPDATE dbo.Modulos SET PortalId = @adminPortal WHERE Id = @serviceBooking;
UPDATE dbo.Modulos SET PortalId = @erpPortal WHERE Id = @permissions;

MERGE dbo.DocumentosFuncionais AS target
USING (VALUES
  (N'DOC-DEMO-LOGIN', @sheila, @login, N'Regra de autenticação e bloqueio de acesso', N'Regra de negocio', N'v2.3', N'Define login, recuperação de senha, tentativas inválidas e bloqueio temporário da conta.', N'Equipe de Produto', N'["login","seguranca","autenticacao"]'),
  (N'DOC-DEMO-AGENDA', @sheila, @booking, N'Fluxo funcional de agendamento', N'Caso de uso', N'v4.1', N'Descreve disponibilidade, seleção de horário, confirmação e prevenção de conflito de agenda.', N'QA & Produto', N'["agendamento","calendario","regressao"]'),
  (N'DOC-DEMO-CANCEL', @sheila, @serviceBooking, N'Critérios de aceite para cancelamento', N'Criterio de aceite', N'v1.8', N'Regras para cancelamento, liberação do horário e notificação ao cliente.', N'Product Owner', N'["cancelamento","notificacao","servicos"]'),
  (N'DOC-DEMO-RBAC', @baseErp, @permissions, N'Matriz de papéis e permissões', N'Documento funcional', N'v3.0', N'Mapeia perfis administrativos, permissões por módulo e restrições para usuários operadores.', N'Governança ERP', N'["permissoes","rbac","auditoria"]')
) AS src (DocumentoId, ProjetoId, ModuloId, Titulo, TipoDocumento, Versao, Resumo, Autor, TagsJson)
ON target.DocumentoId = src.DocumentoId
WHEN MATCHED THEN UPDATE SET
  ProjetoId = src.ProjetoId, ModuloId = src.ModuloId, Titulo = src.Titulo, TipoDocumento = src.TipoDocumento,
  Versao = src.Versao, Resumo = src.Resumo, Autor = src.Autor, TagsJson = src.TagsJson,
  Ativo = 1, DataAtualizacao = DATEADD(MINUTE, -20, SYSDATETIME())
WHEN NOT MATCHED THEN INSERT
  (DocumentoId, ProjetoId, ModuloId, Titulo, TipoDocumento, Versao, Resumo, Autor, TagsJson, Ativo, DataCriacao, DataAtualizacao)
VALUES
  (src.DocumentoId, src.ProjetoId, src.ModuloId, src.Titulo, src.TipoDocumento, src.Versao, src.Resumo, src.Autor, src.TagsJson, 1, DATEADD(DAY, -14, SYSDATETIME()), DATEADD(MINUTE, -20, SYSDATETIME()));

MERGE dbo.Chamados AS target
USING (VALUES
  (N'DEMO-CH-1001', N'Conta permanece bloqueada após redefinição de senha', N'Cliente redefiniu a senha, mas o portal continua exibindo conta bloqueada.', @sheila, @appArea, N'Portal do Cliente', @login, N'Homologação', N'2.3.0', N'Suporte', 5, N'Finalizado', DATEADD(DAY,-5,SYSDATETIME()), DATEADD(DAY,-4,SYSDATETIME())),
  (N'DEMO-CH-1002', N'Horário do agendamento exibido com fuso incorreto', N'Confirmação mostra uma hora de diferença em relação ao horário selecionado.', @sheila, @appArea, N'Portal do Cliente', @booking, N'Homologação', N'4.1.2', N'Cliente', 5, N'Finalizado', DATEADD(DAY,-4,SYSDATETIME()), DATEADD(DAY,-3,SYSDATETIME())),
  (N'DEMO-CH-1003', N'Duplo clique cria agendamentos duplicados', N'Botão confirmar aceita múltiplos envios enquanto a requisição está em processamento.', @sheila, @adminArea, N'Painel Administrativo', @serviceBooking, N'Homologação', N'4.1.3-rc1', N'Interno', 3, N'Em andamento', DATEADD(DAY,-2,SYSDATETIME()), DATEADD(HOUR,-3,SYSDATETIME())),
  (N'DEMO-CH-1004', N'Operador visualiza menu restrito de configuração', N'Perfil operador recebeu acesso visual ao menu reservado para administradores.', @baseErp, @adminArea, N'Backoffice ERP', @permissions, N'QA', N'3.0.5', N'Interno', 5, N'Finalizado', DATEADD(DAY,-8,SYSDATETIME()), DATEADD(DAY,-7,SYSDATETIME())),
  (N'DEMO-CH-1005', N'Cancelamento não envia notificação ao cliente', N'Horário é liberado, porém o e-mail de cancelamento não é disparado.', @sheila, @adminArea, N'Painel Administrativo', @serviceBooking, N'Homologação', N'4.2.0-beta', N'Suporte', 2, N'Em andamento', DATEADD(DAY,-1,SYSDATETIME()), DATEADD(MINUTE,-45,SYSDATETIME()))
) AS src (TicketId, Titulo, Descricao, ProjetoId, AreaId, Portal, ModuloId, Ambiente, Versao, Origem, CurrentStep, LifecycleStatus, CriadoEm, AtualizadoEm)
ON target.TicketId = src.TicketId
WHEN MATCHED THEN UPDATE SET
  Titulo=src.Titulo, DescricaoProblemaCliente=src.Descricao, ProjetoId=src.ProjetoId, AreaId=src.AreaId,
  PortalAreaNome=src.Portal, ModuloId=src.ModuloId, Ambiente=src.Ambiente, Versao=src.Versao,
  Origem=src.Origem, CurrentStep=src.CurrentStep, LifecycleStatus=src.LifecycleStatus,
  CreatedByUserId=COALESCE(target.CreatedByUserId,@userId), UpdatedByUserId=@userId, DataAtualizacao=src.AtualizadoEm,
  DataFinalizacao=CASE WHEN src.LifecycleStatus=N'Finalizado' THEN src.AtualizadoEm ELSE NULL END
WHEN NOT MATCHED THEN INSERT
  (TicketId,Titulo,DescricaoProblemaCliente,ProjetoId,TipoProduto,AreaId,PortalAreaNome,ModuloId,Ambiente,Versao,Origem,
   AccessUrl,BranchName,ChangelogDev,CurrentStep,LifecycleStatus,CreatedByUserId,UpdatedByUserId,DataCriacao,DataAtualizacao,DataFinalizacao)
VALUES
  (src.TicketId,src.Titulo,src.Descricao,src.ProjetoId,N'Aplicação web',src.AreaId,src.Portal,src.ModuloId,src.Ambiente,src.Versao,src.Origem,
   N'https://hml.qa-orbit.demo',N'release/demo-qa',N'Ajustes de validação, feedback visual e idempotência no fluxo.',src.CurrentStep,src.LifecycleStatus,
   @userId,@userId,src.CriadoEm,src.AtualizadoEm,CASE WHEN src.LifecycleStatus=N'Finalizado' THEN src.AtualizadoEm ELSE NULL END);

MERGE dbo.ChamadoProblemas AS target
USING (VALUES
  (N'DEMO-CH-1001',N'Estado de bloqueio não é limpo após redefinição de senha.',N'Reproduzido com usuário que excedeu cinco tentativas inválidas.',N'Após redefinir a senha, a conta deve permitir novo login.',N'O portal mantém a mensagem de conta bloqueada.',N'Regra de autenticação e bloqueio de acesso',N'usuario.demo@exemplo.com'),
  (N'DEMO-CH-1002',N'Data é convertida novamente no frontend durante a confirmação.',N'Indício de conversão UTC duplicada.',N'O horário confirmado deve ser idêntico ao selecionado.',N'Horário apresentado com uma hora de diferença.',N'Fluxo funcional de agendamento',N'Unidade Centro; serviço Consulta'),
  (N'DEMO-CH-1003',N'Envios concorrentes geram duas reservas para o mesmo cliente.',N'Botão não entra em loading e API não rejeita idempotência.',N'Apenas um agendamento deve ser criado.',N'Dois registros são persistidos com poucos milissegundos de diferença.',N'Fluxo funcional de agendamento',N'Cliente 10482; horário 14:30'),
  (N'DEMO-CH-1004',N'Permissão de visualização herdada indevidamente pelo perfil operador.',N'Cache de claims continha permissão administrativa antiga.',N'Operador não deve visualizar configurações sensíveis.',N'Menu de configurações aparecia após troca de perfil.',N'Matriz de papéis e permissões',N'Perfil Operador Loja'),
  (N'DEMO-CH-1005',N'Evento de cancelamento conclui sem publicar a notificação.',N'Fila de e-mail não recebe mensagem quando cancelamento parte do painel.',N'Cliente deve receber e-mail de cancelamento.',N'Cancelamento ocorre, mas nenhuma notificação é enviada.',N'Critérios de aceite para cancelamento',N'Agendamento AG-2026-1842')
) AS src (TicketId,Descricao,Analise,Esperado,Relatado,Doc,Dados)
ON target.TicketId=src.TicketId
WHEN MATCHED THEN UPDATE SET DescricaoEstruturada=src.Descricao,AnaliseInicial=src.Analise,ComportamentoEsperado=src.Esperado,
  ComportamentoRelatado=src.Relatado,DocumentacaoRelacionada=src.Doc,DadosTeste=src.Dados,DataAtualizacao=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (TicketId,DescricaoEstruturada,AnaliseInicial,ComportamentoEsperado,ComportamentoRelatado,DocumentacaoRelacionada,DadosTeste)
VALUES (src.TicketId,src.Descricao,src.Analise,src.Esperado,src.Relatado,src.Doc,src.Dados);

MERGE dbo.ChamadoRetestes AS target
USING (VALUES
  (N'DEMO-CH-1001',N'Conta previamente bloqueada e e-mail de recuperação disponível.',N'Após o hotfix, login realizado com sucesso.',N'Aprovado'),
  (N'DEMO-CH-1002',N'Browser configurado em America/Sao_Paulo.',N'Horário permaneceu consistente na seleção e confirmação.',N'Aprovado'),
  (N'DEMO-CH-1003',N'Latência simulada em 3 segundos.',N'Duplo clique ainda gera duas chamadas POST.',N'Reprovado'),
  (N'DEMO-CH-1004',N'Usuário operador sem sessão anterior.',N'Menu restrito deixou de ser exibido.',N'Aprovado'),
  (N'DEMO-CH-1005',N'Fila de e-mail ativa no ambiente de homologação.',N'Cancelamento liberou o horário; notificação segue pendente.',N'Parcial')
) AS src (TicketId,PreCondicoes,Obtido,Status)
ON target.TicketId=src.TicketId
WHEN MATCHED THEN UPDATE SET PreCondicoes=src.PreCondicoes,ComportamentoObtido=src.Obtido,StatusReteste=src.Status,DataAtualizacao=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (TicketId,PreCondicoes,ComportamentoObtido,StatusReteste)
VALUES (src.TicketId,src.PreCondicoes,src.Obtido,src.Status);

MERGE dbo.ChamadoRetesteQuadros AS target
USING (VALUES
  (N'FRAME-DEMO-1001',N'DEMO-CH-1001',N'Reteste do login aprovado',N'evidencia-login-aprovado.png',N'/storage/chamados/DEMO-CH-1001/quadros/evidencia-login-aprovado.png',N'chamados/DEMO-CH-1001/quadros/evidencia-login-aprovado.png',N'Login realizado após redefinição da senha.',1),
  (N'FRAME-DEMO-1002',N'DEMO-CH-1002',N'Horário corrigido na confirmação',N'evidencia-horario-corrigido.png',N'/storage/chamados/DEMO-CH-1002/quadros/evidencia-horario-corrigido.png',N'chamados/DEMO-CH-1002/quadros/evidencia-horario-corrigido.png',N'Horário selecionado e confirmado permanecem iguais.',1),
  (N'FRAME-DEMO-1003',N'DEMO-CH-1003',N'Duplicidade reproduzida',N'evidencia-duplicidade.png',N'/storage/chamados/DEMO-CH-1003/quadros/evidencia-duplicidade.png',N'chamados/DEMO-CH-1003/quadros/evidencia-duplicidade.png',N'Dois agendamentos criados após duplo clique.',1),
  (N'FRAME-DEMO-1004',N'DEMO-CH-1004',N'Restrição de acesso aprovada',N'evidencia-rbac-aprovado.png',N'/storage/chamados/DEMO-CH-1004/quadros/evidencia-rbac-aprovado.png',N'chamados/DEMO-CH-1004/quadros/evidencia-rbac-aprovado.png',N'Menu administrativo oculto para operador.',1),
  (N'FRAME-DEMO-1005',N'DEMO-CH-1005',N'Notificação pendente',N'evidencia-notificacao-pendente.png',N'/storage/chamados/DEMO-CH-1005/quadros/evidencia-notificacao-pendente.png',N'chamados/DEMO-CH-1005/quadros/evidencia-notificacao-pendente.png',N'Cancelamento concluído sem mensagem na fila.',1)
) AS src (QuadroId,TicketId,Nome,FileName,DownloadUrl,CaminhoStorage,Descricao,Ordem)
ON target.QuadroId=src.QuadroId
WHEN MATCHED THEN UPDATE SET TicketId=src.TicketId,Nome=src.Nome,TimestampLabel=N'print',Descricao=src.Descricao,FileName=src.FileName,
  DownloadUrl=src.DownloadUrl,CaminhoStorage=src.CaminhoStorage,PersistedAt=SYSDATETIME(),OrdemExibicao=src.Ordem,
  AnnotationsJson=N'[]',EditHistoryJson=N'["Evidencia demonstrativa gerada pelo seed"]'
WHEN NOT MATCHED THEN INSERT
  (QuadroId,TicketId,Nome,TimestampLabel,Descricao,FileName,DownloadUrl,CaminhoStorage,PersistedAt,OrdemExibicao,AnnotationsJson,EditHistoryJson)
VALUES
  (src.QuadroId,src.TicketId,src.Nome,N'print',src.Descricao,src.FileName,src.DownloadUrl,src.CaminhoStorage,SYSDATETIME(),src.Ordem,N'[]',N'["Evidencia demonstrativa gerada pelo seed"]');

MERGE dbo.ChamadoClassificacoes AS target
USING (VALUES
  (N'DEMO-CH-1001',1,@login,N'Alta',1,N'Login após recuperação de senha'),
  (N'DEMO-CH-1002',1,@booking,N'Alta',1,N'Consistência de fuso no agendamento'),
  (N'DEMO-CH-1003',1,@serviceBooking,N'Alta',1,N'Idempotência na confirmação'),
  (N'DEMO-CH-1004',1,@permissions,N'Alta',1,N'RBAC do operador'),
  (N'DEMO-CH-1005',1,@serviceBooking,N'Media',1,N'Notificação de cancelamento')
) AS src (TicketId,Reutilizavel,ModuloId,Criticidade,Candidato,Nome)
ON target.TicketId=src.TicketId
WHEN MATCHED THEN UPDATE SET Reutilizavel=src.Reutilizavel,ModuloPrincipalId=src.ModuloId,Criticidade=src.Criticidade,
  CandidatoAutomacao=src.Candidato,NomeAutomacao=src.Nome,DataAtualizacao=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (TicketId,Reutilizavel,ModuloPrincipalId,Criticidade,CandidatoAutomacao,NomeAutomacao)
VALUES (src.TicketId,src.Reutilizavel,src.ModuloId,src.Criticidade,src.Candidato,src.Nome);

MERGE dbo.Bugs AS target
USING (VALUES
  (N'BUG-DEMO-001',N'DEMO-CH-1003',N'Duplo clique cria dois agendamentos',N'Uma única reserva deve ser criada.',N'Duas requisições são processadas e persistidas.',N'Bloqueante',N'Critica',N'Pronto para dev',@sheila,@serviceBooking,@adminArea,N'Homologação',N'4.1.3-rc1',DATEADD(DAY,-2,SYSDATETIME())),
  (N'BUG-DEMO-002',N'DEMO-CH-1005',N'Cliente não recebe e-mail ao cancelar',N'E-mail deve ser disparado após o cancelamento.',N'Fila não recebe a mensagem de notificação.',N'Alta',N'Alta',N'Em analise',@sheila,@serviceBooking,@adminArea,N'Homologação',N'4.2.0-beta',DATEADD(DAY,-1,SYSDATETIME())),
  (N'BUG-DEMO-003',N'DEMO-CH-1001',N'Bloqueio persiste após redefinir senha',N'Conta deve ser liberada após redefinição.',N'Login segue bloqueado até expirar o cache.',N'Alta',N'Alta',N'Concluido',@sheila,@login,@appArea,N'Homologação',N'2.3.0',DATEADD(DAY,-5,SYSDATETIME())),
  (N'BUG-DEMO-004',N'DEMO-CH-1002',N'Confirmação altera horário selecionado',N'Horário confirmado deve permanecer igual.',N'Confirmação adiciona uma hora ao agendamento.',N'Moderada',N'Media',N'Corrigido',@sheila,@booking,@appArea,N'Homologação',N'4.1.2',DATEADD(DAY,-4,SYSDATETIME()))
) AS src (BugId,TicketId,Titulo,Esperado,Obtido,Severidade,Prioridade,Status,ProjetoId,ModuloId,AreaId,Ambiente,Versao,CriadoEm)
ON target.BugId=src.BugId
WHEN MATCHED THEN UPDATE SET TicketId=src.TicketId,Titulo=src.Titulo,ComportamentoEsperado=src.Esperado,ComportamentoObtido=src.Obtido,
  Severidade=src.Severidade,Prioridade=src.Prioridade,StatusBug=src.Status,ProjetoId=src.ProjetoId,ModuloId=src.ModuloId,AreaId=src.AreaId,
  Ambiente=src.Ambiente,Versao=src.Versao,CreatedByUserId=COALESCE(target.CreatedByUserId,@userId),UpdatedByUserId=@userId,DataAtualizacao=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT
  (BugId,TicketId,Titulo,ComportamentoEsperado,ComportamentoObtido,Severidade,Prioridade,StatusBug,ProjetoId,ModuloId,AreaId,Ambiente,Versao,
   Origem,AccessUrl,BranchName,DescricaoProblemaChamado,AnaliseInicial,CreatedByUserId,UpdatedByUserId,DataCriacao,DataAtualizacao)
VALUES
  (src.BugId,src.TicketId,src.Titulo,src.Esperado,src.Obtido,src.Severidade,src.Prioridade,src.Status,src.ProjetoId,src.ModuloId,src.AreaId,src.Ambiente,
   src.Versao,N'Interno',N'https://hml.qa-orbit.demo',N'fix/demo-quality',src.Obtido,N'Falha reproduzida e isolada durante a homologação.',@userId,@userId,src.CriadoEm,SYSDATETIME());

DELETE FROM dbo.BugPassosReproducao WHERE BugId LIKE N'BUG-DEMO-%';
INSERT INTO dbo.BugPassosReproducao (PassoId,BugId,Ordem,DescricaoPasso,ResultadoObservado) VALUES
  (N'BUG-DEMO-001-P1',N'BUG-DEMO-001',1,N'Acessar o painel administrativo e iniciar um novo agendamento.',N'Formulário aberto normalmente.'),
  (N'BUG-DEMO-001-P2',N'BUG-DEMO-001',2,N'Preencher cliente, serviço, data e horário disponíveis.',N'Dados válidos e botão Confirmar habilitado.'),
  (N'BUG-DEMO-001-P3',N'BUG-DEMO-001',3,N'Clicar duas vezes rapidamente no botão Confirmar.',N'Duas requisições POST são enviadas e dois registros são criados.'),
  (N'BUG-DEMO-002-P1',N'BUG-DEMO-002',1,N'Abrir um agendamento confirmado no painel.',N'Detalhes carregados.'),
  (N'BUG-DEMO-002-P2',N'BUG-DEMO-002',2,N'Cancelar o agendamento informando o motivo.',N'Horário é liberado, mas nenhuma mensagem entra na fila de e-mail.'),
  (N'BUG-DEMO-003-P1',N'BUG-DEMO-003',1,N'Bloquear a conta com cinco senhas inválidas.',N'Conta bloqueada conforme regra.'),
  (N'BUG-DEMO-003-P2',N'BUG-DEMO-003',2,N'Redefinir a senha e tentar autenticar novamente.',N'Antes da correção, o cache mantinha o bloqueio.'),
  (N'BUG-DEMO-004-P1',N'BUG-DEMO-004',1,N'Selecionar o horário 09:30 e avançar para confirmação.',N'A confirmação exibia 10:30 antes da correção.');

MERGE dbo.BugQuadros AS target
USING (VALUES
  (N'BUG-DEMO-001-bug-duplicidade.png',N'BUG-DEMO-001',N'Falha de idempotência',N'bug-duplicidade.png',N'/storage/chamados/DEMO-CH-1003/bugs/BUG-DEMO-001/quadros/bug-duplicidade.png',N'chamados/DEMO-CH-1003/bugs/BUG-DEMO-001/quadros/bug-duplicidade.png',N'Dois agendamentos persistidos após duplo clique.',1),
  (N'BUG-DEMO-002-bug-notificacao.png',N'BUG-DEMO-002',N'Fila sem notificação',N'bug-notificacao.png',N'/storage/chamados/DEMO-CH-1005/bugs/BUG-DEMO-002/quadros/bug-notificacao.png',N'chamados/DEMO-CH-1005/bugs/BUG-DEMO-002/quadros/bug-notificacao.png',N'Cancelamento concluído sem evento de e-mail.',1),
  (N'BUG-DEMO-003-bug-login.png',N'BUG-DEMO-003',N'Login após correção',N'bug-login.png',N'/storage/chamados/DEMO-CH-1001/bugs/BUG-DEMO-003/quadros/bug-login.png',N'chamados/DEMO-CH-1001/bugs/BUG-DEMO-003/quadros/bug-login.png',N'Reteste aprovado após limpeza do bloqueio.',1),
  (N'BUG-DEMO-004-bug-fuso.png',N'BUG-DEMO-004',N'Horário consistente',N'bug-fuso.png',N'/storage/chamados/DEMO-CH-1002/bugs/BUG-DEMO-004/quadros/bug-fuso.png',N'chamados/DEMO-CH-1002/bugs/BUG-DEMO-004/quadros/bug-fuso.png',N'Horário corrigido no resumo da confirmação.',1)
) AS src (QuadroId,BugId,Nome,FileName,DownloadUrl,CaminhoStorage,Descricao,Ordem)
ON target.QuadroId=src.QuadroId
WHEN MATCHED THEN UPDATE SET BugId=src.BugId,Nome=src.Nome,TimestampLabel=N'print',Descricao=src.Descricao,FileName=src.FileName,
  DownloadUrl=src.DownloadUrl,CaminhoStorage=src.CaminhoStorage,PersistedAt=SYSDATETIME(),OrdemExibicao=src.Ordem,
  AnnotationsJson=N'[]',EditHistoryJson=N'["Print demonstrativo anexado"]'
WHEN NOT MATCHED THEN INSERT
  (QuadroId,BugId,Nome,TimestampLabel,Descricao,FileName,DownloadUrl,CaminhoStorage,PersistedAt,OrdemExibicao,AnnotationsJson,EditHistoryJson)
VALUES
  (src.QuadroId,src.BugId,src.Nome,N'print',src.Descricao,src.FileName,src.DownloadUrl,src.CaminhoStorage,SYSDATETIME(),src.Ordem,N'[]',N'["Print demonstrativo anexado"]');

MERGE dbo.HistoricoTestes AS target
USING (VALUES
  (N'HIST-DEMO-001',N'DEMO-CH-1001',N'BUG-DEMO-003',@sheila,@login,@appArea,N'Portal do Cliente',N'Login após recuperação de senha',N'Bloqueio persistia após troca de senha.',N'Conta liberada e login permitido.',N'Login realizado com sucesso após hotfix.',N'Aprovado',N'Alta',1,N'Cypress',N'cypress/e2e/login/recuperacao-senha.cy.js',DATEADD(DAY,-4,SYSDATETIME())),
  (N'HIST-DEMO-002',N'DEMO-CH-1002',N'BUG-DEMO-004',@sheila,@booking,@appArea,N'Portal do Cliente',N'Agendamento preserva horário selecionado',N'Conversão duplicada alterava o horário.',N'Horário deve permanecer consistente.',N'Seleção e confirmação exibiram 09:30.',N'Aprovado',N'Alta',1,N'Playwright',N'tests/agendamento/fuso-horario.spec.ts',DATEADD(DAY,-3,SYSDATETIME())),
  (N'HIST-DEMO-003',N'DEMO-CH-1004',NULL,@baseErp,@permissions,@adminArea,N'Backoffice ERP',N'Restrição de menu por perfil',N'Operador visualizava configuração administrativa.',N'Menu deve permanecer oculto.',N'Permissões corrigidas e menu não exibido.',N'Aprovado',N'Alta',0,N'',N'',DATEADD(DAY,-7,SYSDATETIME())),
  (N'HIST-DEMO-004',N'DEMO-CH-1003',N'BUG-DEMO-001',@sheila,@serviceBooking,@adminArea,N'Painel Administrativo',N'Idempotência na confirmação do agendamento',N'Duplo clique cria reservas duplicadas.',N'Apenas uma reserva deve ser persistida.',N'Duas reservas ainda foram criadas.',N'Reprovado',N'Alta',1,N'Cypress',N'cypress/e2e/agendamento/idempotencia.cy.js',DATEADD(HOUR,-3,SYSDATETIME()))
) AS src (HistoricoId,TicketId,BugId,ProjetoId,ModuloId,AreaId,Portal,Fluxo,Resumo,Esperado,Obtido,Resultado,Criticidade,Automacao,Framework,Spec,CriadoEm)
ON target.HistoricoId=src.HistoricoId
WHEN MATCHED THEN UPDATE SET TicketId=src.TicketId,BugId=src.BugId,ProjetoId=src.ProjetoId,ModuloPrincipalId=src.ModuloId,AreaId=src.AreaId,
  PortalAreaNome=src.Portal,FluxoCenario=src.Fluxo,ResumoProblema=src.Resumo,ComportamentoEsperado=src.Esperado,ComportamentoObtido=src.Obtido,
  ResultadoFinal=src.Resultado,Criticidade=src.Criticidade,TemAutomacao=src.Automacao,FrameworkAutomacao=src.Framework,CaminhoSpec=src.Spec,
  CreatedByUserId=COALESCE(target.CreatedByUserId,@userId)
WHEN NOT MATCHED THEN INSERT
  (HistoricoId,TicketId,BugId,ProjetoId,ModuloPrincipalId,AreaId,PortalAreaNome,FluxoCenario,ResumoProblema,ComportamentoEsperado,
   ComportamentoObtido,ResultadoFinal,Criticidade,TemAutomacao,FrameworkAutomacao,CaminhoSpec,PalavraChaveBusca,CreatedByUserId,DataCriacao)
VALUES
  (src.HistoricoId,src.TicketId,src.BugId,src.ProjetoId,src.ModuloId,src.AreaId,src.Portal,src.Fluxo,src.Resumo,src.Esperado,src.Obtido,
   src.Resultado,src.Criticidade,src.Automacao,src.Framework,src.Spec,CONCAT(src.Fluxo,N' ',src.Resumo),@userId,src.CriadoEm);

DELETE FROM dbo.HistoricoTesteTags WHERE HistoricoId LIKE N'HIST-DEMO-%';
INSERT INTO dbo.HistoricoTesteTags (HistoricoId,Tag) VALUES
  (N'HIST-DEMO-001',N'login'),(N'HIST-DEMO-001',N'seguranca'),(N'HIST-DEMO-001',N'regressao'),
  (N'HIST-DEMO-002',N'agendamento'),(N'HIST-DEMO-002',N'fuso-horario'),(N'HIST-DEMO-002',N'frontend'),
  (N'HIST-DEMO-003',N'rbac'),(N'HIST-DEMO-003',N'permissoes'),(N'HIST-DEMO-003',N'auditoria'),
  (N'HIST-DEMO-004',N'idempotencia'),(N'HIST-DEMO-004',N'concorrencia'),(N'HIST-DEMO-004',N'bug-critico');

DELETE FROM dbo.HistoricoTesteQuadros WHERE HistoricoId LIKE N'HIST-DEMO-%';
INSERT INTO dbo.HistoricoTesteQuadros (HistoricoId,QuadroId,OrigemQuadro,FileName,DownloadUrl,CaminhoStorage,Descricao) VALUES
  (N'HIST-DEMO-001',N'FRAME-DEMO-1001',N'retest',N'evidencia-login-aprovado.png',N'/storage/chamados/DEMO-CH-1001/quadros/evidencia-login-aprovado.png',N'chamados/DEMO-CH-1001/quadros/evidencia-login-aprovado.png',N'Login aprovado após recuperação.'),
  (N'HIST-DEMO-002',N'FRAME-DEMO-1002',N'retest',N'evidencia-horario-corrigido.png',N'/storage/chamados/DEMO-CH-1002/quadros/evidencia-horario-corrigido.png',N'chamados/DEMO-CH-1002/quadros/evidencia-horario-corrigido.png',N'Horário consistente na confirmação.'),
  (N'HIST-DEMO-003',N'FRAME-DEMO-1004',N'retest',N'evidencia-rbac-aprovado.png',N'/storage/chamados/DEMO-CH-1004/quadros/evidencia-rbac-aprovado.png',N'chamados/DEMO-CH-1004/quadros/evidencia-rbac-aprovado.png',N'Restrição de menu aprovada.'),
  (N'HIST-DEMO-004',N'FRAME-DEMO-1003',N'retest',N'evidencia-duplicidade.png',N'/storage/chamados/DEMO-CH-1003/quadros/evidencia-duplicidade.png',N'chamados/DEMO-CH-1003/quadros/evidencia-duplicidade.png',N'Duplicidade reproduzida durante o reteste.');

MERGE dbo.TestPlans AS target
USING (VALUES
  (N'TP-DEMO-LOGIN',N'Regressão de autenticação e recuperação de senha',N'Validar login, bloqueio, recuperação e liberação da conta.',@sheila,@login,@appArea,N'DEMO-CH-1001',N'BUG-DEMO-003',N'Regressão',N'Alta',1,N'finalizado'),
  (N'TP-DEMO-AGENDA',N'Bateria crítica de agendamento',N'Cobrir disponibilidade, fuso horário, confirmação e idempotência.',@sheila,@booking,@appArea,N'DEMO-CH-1002',N'BUG-DEMO-004',N'End-to-end',N'Alta',1,N'finalizado'),
  (N'TP-DEMO-RBAC',N'Permissões do perfil operador',N'Garantir que cada papel visualize somente recursos autorizados.',@baseErp,@permissions,@adminArea,N'DEMO-CH-1004',NULL,N'Segurança funcional',N'Alta',1,N'rascunho')
) AS src (Id,Titulo,Objetivo,ProjetoId,ModuloId,AreaId,ChamadoId,BugId,Tipo,Criticidade,Regressao,Status)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET Titulo=src.Titulo,Objetivo=src.Objetivo,ProjetoId=src.ProjetoId,ModuloId=src.ModuloId,AreaId=src.AreaId,
  ChamadoIdOrigem=src.ChamadoId,BugIdOrigem=src.BugId,Tipo=src.Tipo,Criticidade=src.Criticidade,IncluirEmRegressao=src.Regressao,
  Status=src.Status,CriadoPorUsuarioId=COALESCE(target.CriadoPorUsuarioId,@userId),AtualizadoEm=SYSDATETIME(),
  FinalizadoEm=CASE WHEN src.Status=N'finalizado' THEN SYSDATETIME() ELSE NULL END
WHEN NOT MATCHED THEN INSERT
  (Id,Titulo,Objetivo,ProjetoId,ModuloId,AreaId,ChamadoIdOrigem,BugIdOrigem,Tipo,Criticidade,IncluirEmRegressao,Status,CriadoPorUsuarioId,CriadoEm,AtualizadoEm,FinalizadoEm)
VALUES
  (src.Id,src.Titulo,src.Objetivo,src.ProjetoId,src.ModuloId,src.AreaId,src.ChamadoId,src.BugId,src.Tipo,src.Criticidade,src.Regressao,src.Status,
   @userId,DATEADD(DAY,-6,SYSDATETIME()),SYSDATETIME(),CASE WHEN src.Status=N'finalizado' THEN SYSDATETIME() ELSE NULL END);

DELETE FROM dbo.TestPlanSteps WHERE TestPlanId LIKE N'TP-DEMO-%';
INSERT INTO dbo.TestPlanSteps (Id,TestPlanId,Ordem,Acao,ResultadoEsperado) VALUES
  (N'TP-DEMO-LOGIN-1',N'TP-DEMO-LOGIN',1,N'Informar credenciais válidas e autenticar.',N'Usuário é direcionado ao dashboard.'),
  (N'TP-DEMO-LOGIN-2',N'TP-DEMO-LOGIN',2,N'Exceder tentativas inválidas e iniciar recuperação.',N'Conta é bloqueada e fluxo de recuperação fica disponível.'),
  (N'TP-DEMO-LOGIN-3',N'TP-DEMO-LOGIN',3,N'Redefinir a senha e autenticar novamente.',N'Bloqueio é removido e o acesso é concedido.'),
  (N'TP-DEMO-AGENDA-1',N'TP-DEMO-AGENDA',1,N'Selecionar serviço, data e horário disponível.',N'Resumo mantém todos os dados escolhidos.'),
  (N'TP-DEMO-AGENDA-2',N'TP-DEMO-AGENDA',2,N'Confirmar o agendamento com latência simulada.',N'Botão entra em loading e somente uma reserva é criada.'),
  (N'TP-DEMO-AGENDA-3',N'TP-DEMO-AGENDA',3,N'Consultar o agendamento no painel administrativo.',N'Horário e fuso permanecem consistentes.'),
  (N'TP-DEMO-RBAC-1',N'TP-DEMO-RBAC',1,N'Entrar com perfil operador.',N'Apenas menus operacionais ficam visíveis.'),
  (N'TP-DEMO-RBAC-2',N'TP-DEMO-RBAC',2,N'Tentar acessar diretamente uma rota administrativa.',N'Acesso é negado e a tentativa fica auditável.');

MERGE dbo.Demandas AS target
USING (VALUES
  (N'DEMO-DEM-001',N'Nova jornada de agendamento responsivo',N'Evolução do fluxo para reduzir abandono e melhorar confirmação em dispositivos móveis.',@sheila,N'Em andamento',N'Alta'),
  (N'DEMO-DEM-002',N'Revisão de governança de acessos',N'Revisar matriz de papéis, auditoria e expiração de permissões no ERP.',@baseErp,N'Concluida',N'Media')
) AS src (Id,Titulo,Descricao,ProjetoId,Status,Prioridade)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET Titulo=src.Titulo,Descricao=src.Descricao,ProjetoId=src.ProjetoId,Status=src.Status,Prioridade=src.Prioridade,
  ResponsavelId=@userId,CriadoPorUsuarioId=COALESCE(target.CriadoPorUsuarioId,@userId),AtualizadoEm=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (Id,Titulo,Descricao,ProjetoId,Status,Prioridade,ResponsavelId,CriadoPorUsuarioId,CriadoEm,AtualizadoEm)
VALUES (src.Id,src.Titulo,src.Descricao,src.ProjetoId,src.Status,src.Prioridade,@userId,@userId,DATEADD(DAY,-10,SYSDATETIME()),SYSDATETIME());

MERGE dbo.DemandaTarefas AS target
USING (VALUES
  (N'DEMO-TAR-001',N'DEMO-DEM-001',N'Redesenhar seleção de data e horário',N'Validar calendário, slots disponíveis e estados vazios.',@clientPortal,@appArea,@booking,N'Em validacao',1),
  (N'DEMO-TAR-002',N'DEMO-DEM-001',N'Confirmação resiliente do agendamento',N'Adicionar loading, idempotência e feedback de sucesso.',@adminPortal,@adminArea,@serviceBooking,N'Em validacao',2),
  (N'DEMO-TAR-003',N'DEMO-DEM-002',N'Revisar permissões do operador',N'Comparar matriz funcional com claims e menus disponíveis.',@erpPortal,@adminArea,@permissions,N'Concluida',1)
) AS src (Id,DemandaId,Titulo,Descricao,PortalId,AreaId,ModuloId,Status,Ordem)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET Titulo=src.Titulo,Descricao=src.Descricao,PortalId=src.PortalId,AreaId=src.AreaId,ModuloId=src.ModuloId,
  Status=src.Status,Ordem=src.Ordem,AtualizadoEm=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (Id,DemandaId,Titulo,Descricao,PortalId,AreaId,ModuloId,Status,Ordem)
VALUES (src.Id,src.DemandaId,src.Titulo,src.Descricao,src.PortalId,src.AreaId,src.ModuloId,src.Status,src.Ordem);

MERGE dbo.DemandaCenarios AS target
USING (VALUES
  (N'DEMO-CEN-001',N'DEMO-DEM-001',N'DEMO-TAR-001',N'Listar horários disponíveis no mobile',N'Cliente consulta os slots sem quebra de layout.',N'principal',N'passou',N'Validado em 390x844 e 412x915.'),
  (N'DEMO-CEN-002',N'DEMO-DEM-001',N'DEMO-TAR-002',N'Impedir envio duplicado',N'Duplo clique não pode criar mais de uma reserva.',N'principal',N'falhou',N'Bug BUG-DEMO-001 aberto para correção.'),
  (N'DEMO-CEN-003',N'DEMO-DEM-001',N'DEMO-TAR-002',N'Retornar feedback após confirmação',N'Exibir protocolo e resumo da reserva.',N'auxiliar',N'parcial',N'Feedback visual aprovado; notificação ainda pendente.'),
  (N'DEMO-CEN-004',N'DEMO-DEM-002',N'DEMO-TAR-003',N'Ocultar configurações do operador',N'Perfil operador não visualiza menus restritos.',N'principal',N'passou',N'Validado após limpeza do cache de claims.')
) AS src (Id,DemandaId,TarefaId,Titulo,Descricao,Tipo,Status,Observacoes)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET Titulo=src.Titulo,Descricao=src.Descricao,Tipo=src.Tipo,Status=src.Status,Observacoes=src.Observacoes,
  CriadoPorUsuarioId=COALESCE(target.CriadoPorUsuarioId,@userId),AtualizadoEm=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT (Id,DemandaId,DemandaTarefaId,Titulo,Descricao,Tipo,Status,Observacoes,CriadoPorUsuarioId)
VALUES (src.Id,src.DemandaId,src.TarefaId,src.Titulo,src.Descricao,src.Tipo,src.Status,src.Observacoes,@userId);

MERGE dbo.DatabaseTests AS target
USING (VALUES
  (N'DBTEST-DEMO-001',@sheila,@booking,N'Validar duplicidade de agendamento',N'Buscar reservas do mesmo cliente e horário.',N'Confirmar se o bug gerou dois registros.',N'Homologação',N'SELECT ClienteId, DataHora, COUNT(*) Total FROM Agendamentos GROUP BY ClienteId, DataHora HAVING COUNT(*) > 1;',N'Nenhuma duplicidade deve ser retornada.',N'Foi encontrado um par duplicado para o cliente de teste.',N'Reprovado',N'Evidência relacionada ao BUG-DEMO-001.'),
  (N'DBTEST-DEMO-002',@sheila,@booking,N'Validar liberação de horário cancelado',N'Consultar status e disponibilidade após cancelamento.',N'Garantir que o slot volte a ficar disponível.',N'Homologação',N'SELECT Status, Disponivel FROM Agendamentos WHERE Id = 1842;',N'Status Cancelado e Disponivel igual a 1.',N'Registro cancelado e horário liberado.',N'Aprovado',N'A notificação é validada separadamente.'),
  (N'DBTEST-DEMO-003',@baseErp,@permissions,N'Auditar permissões do operador',N'Listar permissões administrativas associadas ao papel.',N'Identificar grants indevidos.',N'QA',N'SELECT Permissao FROM PapelPermissoes WHERE Papel = ''OPERADOR'' AND Permissao LIKE ''ADMIN%'';',N'Consulta não deve retornar linhas.',N'Nenhuma permissão administrativa encontrada.',N'Aprovado',N'Reteste após atualização da matriz RBAC.'),
  (N'DBTEST-DEMO-004',@sheila,@login,N'Confirmar limpeza do bloqueio',N'Consultar estado da conta após redefinição.',N'Validar persistência da liberação.',N'Homologação',N'SELECT Bloqueado, TentativasInvalidas FROM Usuarios WHERE Email = ''usuario.demo@exemplo.com'';',N'Bloqueado igual a 0 e tentativas igual a 0.',N'Estado atualizado corretamente.',N'Aprovado',N'Complementa a validação funcional do login.')
) AS src (Id,ProjetoId,ModuloId,Nome,Cenario,Objetivo,Ambiente,Consulta,Esperado,Obtido,Status,Observacoes)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET ProjetoId=src.ProjetoId,ModuloId=src.ModuloId,Nome=src.Nome,Cenario=src.Cenario,Objetivo=src.Objetivo,
  Ambiente=src.Ambiente,ConsultaSql=src.Consulta,ResultadoEsperado=src.Esperado,ResultadoObtido=src.Obtido,Status=src.Status,
  Observacoes=src.Observacoes,CriadoPorUsuarioId=COALESCE(target.CriadoPorUsuarioId,@userId),AtualizadoEm=SYSDATETIME()
WHEN NOT MATCHED THEN INSERT
  (Id,ProjetoId,ModuloId,Nome,Cenario,Objetivo,Ambiente,ConsultaSql,ResultadoEsperado,ResultadoObtido,Status,Observacoes,CriadoPorUsuarioId,CriadoEm,AtualizadoEm)
VALUES
  (src.Id,src.ProjetoId,src.ModuloId,src.Nome,src.Cenario,src.Objetivo,src.Ambiente,src.Consulta,src.Esperado,src.Obtido,src.Status,src.Observacoes,
   @userId,DATEADD(DAY,-3,SYSDATETIME()),SYSDATETIME());

MERGE dbo.AutomationRuns AS target
USING (VALUES
  (N'RUN-DEMO-001',N'Smoke crítico do portal',N'battery',N'cypress',N'https://hml.qa-orbit.demo',N'passed',DATEADD(HOUR,-8,SYSDATETIME()),DATEADD(MINUTE,-470,SYSDATETIME()),610000,4,4,0,DATEADD(HOUR,-8,SYSDATETIME())),
  (N'RUN-DEMO-002',N'Regressão de agendamento',N'battery',N'cypress',N'https://hml.qa-orbit.demo',N'partial',DATEADD(HOUR,-4,SYSDATETIME()),DATEADD(MINUTE,-215,SYSDATETIME()),420000,3,2,1,DATEADD(HOUR,-4,SYSDATETIME())),
  (N'RUN-DEMO-003',N'RBAC do Backoffice',N'single',N'playwright',N'https://erp-hml.qa-orbit.demo',N'passed',DATEADD(DAY,-1,SYSDATETIME()),DATEADD(MINUTE,-1410,SYSDATETIME()),90000,1,1,0,DATEADD(DAY,-1,SYSDATETIME()))
) AS src (Id,Name,Type,Framework,BaseUrl,Status,StartedAt,FinishedAt,DurationMs,Total,Passed,Failed,CreatedAt)
ON target.Id=src.Id
WHEN MATCHED THEN UPDATE SET Name=src.Name,Type=src.Type,Framework=src.Framework,BaseUrl=src.BaseUrl,Status=src.Status,
  StartedAt=src.StartedAt,FinishedAt=src.FinishedAt,DurationMs=src.DurationMs,Total=src.Total,Passed=src.Passed,Failed=src.Failed,CreatedAt=src.CreatedAt
WHEN NOT MATCHED THEN INSERT (Id,Name,Type,Framework,BaseUrl,Status,StartedAt,FinishedAt,DurationMs,Total,Passed,Failed,CreatedAt)
VALUES (src.Id,src.Name,src.Type,src.Framework,src.BaseUrl,src.Status,src.StartedAt,src.FinishedAt,src.DurationMs,src.Total,src.Passed,src.Failed,src.CreatedAt);

DELETE FROM dbo.AutomationRunItems WHERE RunId LIKE N'RUN-DEMO-%';
INSERT INTO dbo.AutomationRunItems
  (Id,RunId,SpecName,SpecPath,Framework,Status,ExitCode,DurationMs,MainError,StdoutSanitized,StderrSanitized,CommandText,BaseUrl,CreatedAt)
VALUES
  (N'RUN-DEMO-001-I1',N'RUN-DEMO-001',N'Login válido',N'cypress/e2e/login/login-valido.cy.js',N'cypress',N'passed',0,82000,N'',N'4 tests passed',N'',N'npx cypress run --spec login-valido.cy.js',N'https://hml.qa-orbit.demo',DATEADD(HOUR,-8,SYSDATETIME())),
  (N'RUN-DEMO-001-I2',N'RUN-DEMO-001',N'Recuperação de senha',N'cypress/e2e/login/recuperacao-senha.cy.js',N'cypress',N'passed',0,97000,N'',N'5 tests passed',N'',N'npx cypress run --spec recuperacao-senha.cy.js',N'https://hml.qa-orbit.demo',DATEADD(HOUR,-8,SYSDATETIME())),
  (N'RUN-DEMO-002-I1',N'RUN-DEMO-002',N'Criar agendamento',N'cypress/e2e/agendamento/criar.cy.js',N'cypress',N'passed',0,115000,N'',N'3 tests passed',N'',N'npx cypress run --spec criar.cy.js',N'https://hml.qa-orbit.demo',DATEADD(HOUR,-4,SYSDATETIME())),
  (N'RUN-DEMO-002-I2',N'RUN-DEMO-002',N'Idempotência da confirmação',N'cypress/e2e/agendamento/idempotencia.cy.js',N'cypress',N'failed',1,138000,N'Esperado 1 reserva, mas foram encontradas 2.',N'2 tests passed, 1 failed',N'AssertionError: expected 2 to equal 1',N'npx cypress run --spec idempotencia.cy.js',N'https://hml.qa-orbit.demo',DATEADD(HOUR,-4,SYSDATETIME())),
  (N'RUN-DEMO-003-I1',N'RUN-DEMO-003',N'Menus do operador',N'tests/rbac/operador.spec.ts',N'playwright',N'passed',0,90000,N'',N'1 test passed',N'',N'npx playwright test operador.spec.ts',N'https://erp-hml.qa-orbit.demo',DATEADD(DAY,-1,SYSDATETIME()));

IF NOT EXISTS (SELECT 1 FROM dbo.database_schemas WHERE Nome=N'Banco Operacional de Agendamentos')
  INSERT INTO dbo.database_schemas (Nome,Descricao,ProjetoId,BancoTipo) VALUES
    (N'Banco Operacional de Agendamentos',N'Schema demonstrativo para investigação de clientes, serviços, agendas e reservas.',@sheila,N'sqlserver');

DECLARE @schemaId INT = (SELECT TOP 1 Id FROM dbo.database_schemas WHERE Nome=N'Banco Operacional de Agendamentos');

IF NOT EXISTS (SELECT 1 FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Clientes')
  INSERT INTO dbo.database_tables (SchemaId,NomeTabela,SchemaNome,Descricao) VALUES (@schemaId,N'Clientes',N'dbo',N'Cadastro principal de clientes.');
IF NOT EXISTS (SELECT 1 FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Servicos')
  INSERT INTO dbo.database_tables (SchemaId,NomeTabela,SchemaNome,Descricao) VALUES (@schemaId,N'Servicos',N'dbo',N'Catálogo de serviços disponíveis.');
IF NOT EXISTS (SELECT 1 FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Agendamentos')
  INSERT INTO dbo.database_tables (SchemaId,NomeTabela,SchemaNome,Descricao) VALUES (@schemaId,N'Agendamentos',N'dbo',N'Reservas criadas pelos clientes.');
IF NOT EXISTS (SELECT 1 FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Notificacoes')
  INSERT INTO dbo.database_tables (SchemaId,NomeTabela,SchemaNome,Descricao) VALUES (@schemaId,N'Notificacoes',N'dbo',N'Fila e histórico de notificações.');

DECLARE @clientesTable INT=(SELECT TOP 1 Id FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Clientes');
DECLARE @servicosTable INT=(SELECT TOP 1 Id FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Servicos');
DECLARE @agendamentosTable INT=(SELECT TOP 1 Id FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Agendamentos');
DECLARE @notificacoesTable INT=(SELECT TOP 1 Id FROM dbo.database_tables WHERE SchemaId=@schemaId AND NomeTabela=N'Notificacoes');

IF NOT EXISTS (SELECT 1 FROM dbo.database_columns WHERE TableId=@clientesTable)
BEGIN
  INSERT INTO dbo.database_columns (TableId,NomeColuna,TipoDado,Tamanho,PermiteNulo,IsPrimaryKey,IsForeignKey,OrdinalPosition) VALUES
    (@clientesTable,N'ClienteId',N'int',NULL,0,1,0,1),(@clientesTable,N'Nome',N'nvarchar',180,0,0,0,2),(@clientesTable,N'Email',N'nvarchar',180,0,0,0,3);
END;
IF NOT EXISTS (SELECT 1 FROM dbo.database_columns WHERE TableId=@servicosTable)
BEGIN
  INSERT INTO dbo.database_columns (TableId,NomeColuna,TipoDado,Tamanho,PermiteNulo,IsPrimaryKey,IsForeignKey,OrdinalPosition) VALUES
    (@servicosTable,N'ServicoId',N'int',NULL,0,1,0,1),(@servicosTable,N'Nome',N'nvarchar',180,0,0,0,2),(@servicosTable,N'Ativo',N'bit',NULL,0,0,0,3);
END;
IF NOT EXISTS (SELECT 1 FROM dbo.database_columns WHERE TableId=@agendamentosTable)
BEGIN
  INSERT INTO dbo.database_columns (TableId,NomeColuna,TipoDado,Tamanho,PermiteNulo,IsPrimaryKey,IsForeignKey,OrdinalPosition) VALUES
    (@agendamentosTable,N'AgendamentoId',N'int',NULL,0,1,0,1),(@agendamentosTable,N'ClienteId',N'int',NULL,0,0,1,2),
    (@agendamentosTable,N'ServicoId',N'int',NULL,0,0,1,3),(@agendamentosTable,N'DataHora',N'datetime2',NULL,0,0,0,4),
    (@agendamentosTable,N'Status',N'nvarchar',40,0,0,0,5),(@agendamentosTable,N'IdempotencyKey',N'nvarchar',120,1,0,0,6);
END;
IF NOT EXISTS (SELECT 1 FROM dbo.database_columns WHERE TableId=@notificacoesTable)
BEGIN
  INSERT INTO dbo.database_columns (TableId,NomeColuna,TipoDado,Tamanho,PermiteNulo,IsPrimaryKey,IsForeignKey,OrdinalPosition) VALUES
    (@notificacoesTable,N'NotificacaoId',N'int',NULL,0,1,0,1),(@notificacoesTable,N'AgendamentoId',N'int',NULL,0,0,1,2),
    (@notificacoesTable,N'Tipo',N'nvarchar',40,0,0,0,3),(@notificacoesTable,N'StatusEnvio',N'nvarchar',40,0,0,0,4);
END;

DECLARE @agClienteCol INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@agendamentosTable AND NomeColuna=N'ClienteId');
DECLARE @clientePk INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@clientesTable AND NomeColuna=N'ClienteId');
DECLARE @agServicoCol INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@agendamentosTable AND NomeColuna=N'ServicoId');
DECLARE @servicoPk INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@servicosTable AND NomeColuna=N'ServicoId');
DECLARE @notifAgCol INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@notificacoesTable AND NomeColuna=N'AgendamentoId');
DECLARE @agPk INT=(SELECT TOP 1 Id FROM dbo.database_columns WHERE TableId=@agendamentosTable AND NomeColuna=N'AgendamentoId');

IF NOT EXISTS (SELECT 1 FROM dbo.database_relationships WHERE SchemaId=@schemaId AND NomeConstraint=N'FK_Agendamentos_Clientes')
  INSERT INTO dbo.database_relationships (SchemaId,TabelaOrigemId,ColunaOrigemId,TabelaDestinoId,ColunaDestinoId,NomeConstraint,TipoRelacao)
  VALUES (@schemaId,@agendamentosTable,@agClienteCol,@clientesTable,@clientePk,N'FK_Agendamentos_Clientes',N'many-to-one');
IF NOT EXISTS (SELECT 1 FROM dbo.database_relationships WHERE SchemaId=@schemaId AND NomeConstraint=N'FK_Agendamentos_Servicos')
  INSERT INTO dbo.database_relationships (SchemaId,TabelaOrigemId,ColunaOrigemId,TabelaDestinoId,ColunaDestinoId,NomeConstraint,TipoRelacao)
  VALUES (@schemaId,@agendamentosTable,@agServicoCol,@servicosTable,@servicoPk,N'FK_Agendamentos_Servicos',N'many-to-one');
IF NOT EXISTS (SELECT 1 FROM dbo.database_relationships WHERE SchemaId=@schemaId AND NomeConstraint=N'FK_Notificacoes_Agendamentos')
  INSERT INTO dbo.database_relationships (SchemaId,TabelaOrigemId,ColunaOrigemId,TabelaDestinoId,ColunaDestinoId,NomeConstraint,TipoRelacao)
  VALUES (@schemaId,@notificacoesTable,@notifAgCol,@agendamentosTable,@agPk,N'FK_Notificacoes_Agendamentos',N'many-to-one');

IF NOT EXISTS (SELECT 1 FROM dbo.database_imports WHERE SchemaId=@schemaId AND NomeArquivo=N'demo-agendamentos-schema.json')
  INSERT INTO dbo.database_imports (SchemaId,NomeArquivo,TipoArquivo,Status,MensagemErro)
  VALUES (@schemaId,N'demo-agendamentos-schema.json',N'json',N'success',NULL);

COMMIT TRANSACTION;
`

try {
  await pool.request().query(sql)
  const result = await pool.request().query(`
    SELECT 'Documentos' AS Item, COUNT(*) AS Total FROM dbo.DocumentosFuncionais WHERE DocumentoId LIKE 'DOC-DEMO-%'
    UNION ALL SELECT 'Chamados', COUNT(*) FROM dbo.Chamados WHERE TicketId LIKE 'DEMO-CH-%'
    UNION ALL SELECT 'Bugs', COUNT(*) FROM dbo.Bugs WHERE BugId LIKE 'BUG-DEMO-%'
    UNION ALL SELECT 'Historicos', COUNT(*) FROM dbo.HistoricoTestes WHERE HistoricoId LIKE 'HIST-DEMO-%'
    UNION ALL SELECT 'Test Plans', COUNT(*) FROM dbo.TestPlans WHERE Id LIKE 'TP-DEMO-%'
    UNION ALL SELECT 'Demandas', COUNT(*) FROM dbo.Demandas WHERE Id LIKE 'DEMO-DEM-%'
    UNION ALL SELECT 'Testes de banco', COUNT(*) FROM dbo.DatabaseTests WHERE Id LIKE 'DBTEST-DEMO-%'
    UNION ALL SELECT 'Execucoes', COUNT(*) FROM dbo.AutomationRuns WHERE Id LIKE 'RUN-DEMO-%';
  `)
  console.table(result.recordset)
} finally {
  await closePool()
}

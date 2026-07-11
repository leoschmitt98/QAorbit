import { Router } from 'express'
import { createRequest, executeTrustedJson, getPool, queryTrustedJson, sql } from '../db.js'

const router = Router()

function normalizeProject(row = {}) {
  return {
    id: String(row.id || row.Id || ''),
    nome: String(row.nome || row.Nome || ''),
  }
}

function normalizeDeleteSummary(row = {}) {
  return {
    deletedProjectId: String(row.deletedProjectId || row.DeletedProjectId || ''),
    deletedProjectName: String(row.deletedProjectName || row.DeletedProjectName || ''),
    deletedPortals: 0,
    deletedModules: 0,
    deletedDocuments: 0,
    deletedTickets: Number(row.deletedSmartRecorderSessions || row.DeletedSmartRecorderSessions || 0),
    deletedBugs: 0,
    deletedHistoricalTests: 0,
    deletedTestPlans: Number(row.deletedAutomationRuns || row.DeletedAutomationRuns || 0),
    deletedDemandas: 0,
  }
}

function escapeSqlString(value) {
  return String(value || '').replace(/'/g, "''")
}

router.get('/', async (_req, res) => {
  try {
    const pool = await getPool()

    if (!pool) {
      const rows = await queryTrustedJson(`
        SELECT
          CAST(Id AS VARCHAR(20)) AS id,
          Nome AS nome
        FROM dbo.Projetos
        WHERE Ativo = 1
      `)
      return res.json(rows.map(normalizeProject))
    }

    const result = await createRequest(pool).query(`
      SELECT
        CAST(Id AS VARCHAR(20)) AS id,
        Nome AS nome
      FROM dbo.Projetos
      WHERE Ativo = 1
      ORDER BY Nome
    `)

    return res.json(result.recordset.map(normalizeProject))
  } catch (error) {
    return res.status(500).json({
      message: 'Nao foi possivel carregar os projetos de automacao.',
      detail: error instanceof Error ? error.message : 'Erro desconhecido',
    })
  }
})

router.post('/', async (req, res) => {
  const nome = String(req.body?.nome || '').trim()

  if (!nome) {
    return res.status(400).json({ message: 'Informe o nome do projeto.' })
  }

  if (nome.length > 200) {
    return res.status(400).json({ message: 'O nome do projeto deve ter no maximo 200 caracteres.' })
  }

  try {
    const pool = await getPool()

    if (!pool) {
      const safeNome = escapeSqlString(nome)
      const rows = await executeTrustedJson(`
        DECLARE @Inserted TABLE (id VARCHAR(20), nome NVARCHAR(200));

        IF EXISTS (SELECT 1 FROM dbo.Projetos WHERE Nome = N'${safeNome}' AND Ativo = 1)
          THROW 51001, 'Ja existe um projeto ativo com este nome.', 1;

        INSERT INTO dbo.Projetos (Nome, Ativo, DataCriacao, DataAtualizacao)
        OUTPUT CAST(inserted.Id AS VARCHAR(20)), inserted.Nome INTO @Inserted
        VALUES (N'${safeNome}', 1, SYSDATETIME(), SYSDATETIME());

        SELECT id, nome FROM @Inserted FOR JSON PATH;
      `)
      return res.status(201).json(normalizeProject(rows[0]))
    }

    const request = createRequest(pool)
    request.input('nome', sql.NVarChar(200), nome)
    const result = await request.query(`
      IF EXISTS (SELECT 1 FROM dbo.Projetos WHERE Nome = @nome AND Ativo = 1)
        THROW 51001, 'Ja existe um projeto ativo com este nome.', 1;

      DECLARE @Inserted TABLE (id VARCHAR(20), nome NVARCHAR(200));

      INSERT INTO dbo.Projetos (Nome, Ativo, DataCriacao, DataAtualizacao)
      OUTPUT CAST(inserted.Id AS VARCHAR(20)), inserted.Nome INTO @Inserted
      VALUES (@nome, 1, SYSDATETIME(), SYSDATETIME());

      SELECT id, nome FROM @Inserted;
    `)

    return res.status(201).json(normalizeProject(result.recordset[0]))
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    return res.status(detail.includes('Ja existe') ? 409 : 500).json({
      message: detail.includes('Ja existe') ? 'Ja existe um projeto ativo com este nome.' : 'Nao foi possivel cadastrar o projeto.',
      detail,
    })
  }
})

router.delete('/:projectId', async (req, res) => {
  const projectId = Number(req.params.projectId)

  if (!Number.isInteger(projectId)) {
    return res.status(400).json({ message: 'projectId invalido.' })
  }

  try {
    const pool = await getPool()

    if (!pool) {
      const rows = await executeTrustedJson(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;

        DECLARE @DeletedProjectName NVARCHAR(200);
        DECLARE @DeletedSmartRecorderSessions INT = 0;

        SELECT @DeletedProjectName = Nome FROM dbo.Projetos WHERE Id = ${projectId};
        IF @DeletedProjectName IS NULL
          THROW 51000, 'Projeto nao encontrado.', 1;

        DELETE FROM dbo.SmartRecorderSessions WHERE ProjetoId = ${projectId};
        SET @DeletedSmartRecorderSessions = @@ROWCOUNT;

        DELETE FROM dbo.Projetos WHERE Id = ${projectId};

        SELECT
          CAST(${projectId} AS VARCHAR(20)) AS deletedProjectId,
          @DeletedProjectName AS deletedProjectName,
          @DeletedSmartRecorderSessions AS deletedSmartRecorderSessions,
          0 AS deletedAutomationRuns
        FOR JSON PATH;

        COMMIT TRANSACTION;
      `)
      return res.json(normalizeDeleteSummary(rows[0]))
    }

    const transaction = new sql.Transaction(pool)
    await transaction.begin()

    try {
      const projectRequest = transaction.request()
      projectRequest.input('projectId', sql.Int, projectId)
      const projectResult = await projectRequest.query('SELECT TOP 1 Nome FROM dbo.Projetos WHERE Id = @projectId')
      const projectName = projectResult.recordset[0]?.Nome

      if (!projectName) {
        const error = new Error('Projeto nao encontrado.')
        error.statusCode = 404
        throw error
      }

      const deleteSessionsRequest = transaction.request()
      deleteSessionsRequest.input('projectId', sql.Int, projectId)
      const sessionsResult = await deleteSessionsRequest.query('DELETE FROM dbo.SmartRecorderSessions WHERE ProjetoId = @projectId')

      const deleteProjectRequest = transaction.request()
      deleteProjectRequest.input('projectId', sql.Int, projectId)
      await deleteProjectRequest.query('DELETE FROM dbo.Projetos WHERE Id = @projectId')

      await transaction.commit()

      return res.json(normalizeDeleteSummary({
        deletedProjectId: projectId,
        deletedProjectName: projectName,
        deletedSmartRecorderSessions: sessionsResult.rowsAffected[0] || 0,
        deletedAutomationRuns: 0,
      }))
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    const status = detail.includes('Projeto nao encontrado') ? 404 : 500

    return res.status(status).json({
      message: status === 404 ? 'Projeto nao encontrado.' : 'Nao foi possivel excluir o projeto de automacao.',
      detail,
    })
  }
})

export default router

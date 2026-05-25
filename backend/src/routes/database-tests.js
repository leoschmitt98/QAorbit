import crypto from 'node:crypto'
import { Router } from 'express'
import { canAccessOwnedRecord, resolveWorkspaceScope } from '../lib/auth.js'
import { createRequest, getPool, sql } from '../db.js'

const router = Router()
const BLOCKED_SQL_COMMANDS = ['UPDATE', 'DELETE', 'DROP', 'TRUNCATE', 'ALTER', 'INSERT', 'EXEC', 'MERGE', 'CREATE']
const ALLOWED_STATUSES = ['Pendente', 'Aprovado', 'Reprovado', 'Precisa analise']
const READ_ONLY_MESSAGE = 'Por seguranca, o QA Orbit permite inicialmente apenas consultas de leitura. Utilize comandos SELECT para validar os dados.'

let schemaReadyPromise

function normalizeString(value, limit = 0) {
  const normalized = String(value ?? '').trim()
  return limit > 0 ? normalized.slice(0, limit) : normalized
}

function normalizeMultiline(value) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim()
}

function toNullableInt(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null
}

function newId() {
  return `database-test-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
}

function normalizeStatus(value) {
  const normalized = normalizeString(value, 40)
  return ALLOWED_STATUSES.includes(normalized) ? normalized : 'Pendente'
}

export function validateReadOnlySql(rawSql) {
  const sqlText = normalizeMultiline(rawSql)
  if (!sqlText) return { ok: true }

  const withoutComments = sqlText
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .trim()

  if (!/^(select|with)\b/i.test(withoutComments)) {
    return { ok: false, message: READ_ONLY_MESSAGE }
  }

  const semicolonMatches = withoutComments.match(/;/g) || []
  if (semicolonMatches.length > 1 || (semicolonMatches.length === 1 && !/;\s*$/.test(withoutComments))) {
    return { ok: false, message: 'Por seguranca, envie apenas uma consulta por vez no QA Orbit.' }
  }

  const commandPattern = new RegExp(`\\b(${BLOCKED_SQL_COMMANDS.join('|')})\\b`, 'i')
  if (commandPattern.test(withoutComments)) {
    return { ok: false, message: READ_ONLY_MESSAGE }
  }

  return { ok: true }
}

async function ensureDatabaseTestsSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = await getPool()
      if (!pool) return

      await createRequest(pool).query(`
        IF OBJECT_ID('dbo.DatabaseTests', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.DatabaseTests (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            ProjetoId INT NOT NULL,
            ModuloId INT NULL,
            Nome NVARCHAR(250) NOT NULL,
            Cenario NVARCHAR(MAX) NULL,
            Objetivo NVARCHAR(MAX) NULL,
            Ambiente NVARCHAR(180) NULL,
            ConsultaSql NVARCHAR(MAX) NULL,
            ResultadoEsperado NVARCHAR(MAX) NULL,
            ResultadoObtido NVARCHAR(MAX) NULL,
            Status NVARCHAR(40) NOT NULL CONSTRAINT DF_DatabaseTests_Status DEFAULT ('Pendente'),
            Observacoes NVARCHAR(MAX) NULL,
            CriadoPorUsuarioId NVARCHAR(120) NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DatabaseTests_CriadoEm DEFAULT (SYSDATETIME()),
            AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_DatabaseTests_AtualizadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_DatabaseTests_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
            CONSTRAINT FK_DatabaseTests_Modulos FOREIGN KEY (ModuloId) REFERENCES dbo.Modulos (Id)
          );

          CREATE INDEX IX_DatabaseTests_ProjetoModulo ON dbo.DatabaseTests (ProjetoId, ModuloId);
          CREATE INDEX IX_DatabaseTests_Status ON dbo.DatabaseTests (Status);
          CREATE INDEX IX_DatabaseTests_CriadoPorUsuarioId ON dbo.DatabaseTests (CriadoPorUsuarioId);
          CREATE INDEX IX_DatabaseTests_AtualizadoEm ON dbo.DatabaseTests (AtualizadoEm DESC);
        END;
      `)
    })().catch((error) => {
      schemaReadyPromise = null
      throw error
    })
  }

  return schemaReadyPromise
}

function mapDatabaseTest(row) {
  return {
    id: row.Id,
    projectId: row.ProjetoId ? String(row.ProjetoId) : '',
    projectName: row.ProjectName || '',
    moduleId: row.ModuloId ? String(row.ModuloId) : '',
    moduleName: row.ModuleName || '',
    name: row.Nome || '',
    scenario: row.Cenario || '',
    objective: row.Objetivo || '',
    environment: row.Ambiente || '',
    sqlQuery: row.ConsultaSql || '',
    expectedResult: row.ResultadoEsperado || '',
    actualResult: row.ResultadoObtido || '',
    status: row.Status || 'Pendente',
    notes: row.Observacoes || '',
    createdByUserId: row.CriadoPorUsuarioId || '',
    ownerName: row.OwnerName || '',
    createdAt: row.CriadoEm ? new Date(row.CriadoEm).toISOString() : null,
    updatedAt: row.AtualizadoEm ? new Date(row.AtualizadoEm).toISOString() : null,
  }
}

async function loadDatabaseTest(testId, auth) {
  const pool = await getPool()
  if (!pool) throw new Error('Testes com banco requerem banco configurado.')

  const request = createRequest(pool)
  request.input('id', sql.NVarChar(120), normalizeString(testId, 120))
  const result = await request.query(`
    SELECT TOP 1 d.*, p.Nome AS ProjectName, m.Nome AS ModuleName, u.Nome AS OwnerName
    FROM dbo.DatabaseTests d
    INNER JOIN dbo.Projetos p ON p.Id = d.ProjetoId
    LEFT JOIN dbo.Modulos m ON m.Id = d.ModuloId
    LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = d.CriadoPorUsuarioId
    WHERE d.Id = @id
  `)

  const record = result.recordset[0]
  if (!record) throw new Error('Teste com banco nao encontrado.')
  if (!canAccessOwnedRecord(auth, record.CriadoPorUsuarioId)) {
    throw new Error('Acesso restrito a este teste com banco.')
  }
  return mapDatabaseTest(record)
}

function bindDatabaseTestPayload(request, payload, auth, id = null) {
  const projectId = toNullableInt(payload?.projectId)
  const moduleId = toNullableInt(payload?.moduleId)
  const name = normalizeString(payload?.name, 250)
  if (!projectId || !name) {
    throw new Error('Nome do teste e projeto sao obrigatorios.')
  }

  const sqlQuery = normalizeMultiline(payload?.sqlQuery)
  const validation = validateReadOnlySql(sqlQuery)
  if (!validation.ok) {
    throw new Error(validation.message)
  }

  if (id) request.input('id', sql.NVarChar(120), id)
  request.input('projectId', sql.Int, projectId)
  request.input('moduleId', sql.Int, moduleId)
  request.input('name', sql.NVarChar(250), name)
  request.input('scenario', sql.NVarChar(sql.MAX), normalizeMultiline(payload?.scenario))
  request.input('objective', sql.NVarChar(sql.MAX), normalizeMultiline(payload?.objective))
  request.input('environment', sql.NVarChar(180), normalizeString(payload?.environment, 180))
  request.input('sqlQuery', sql.NVarChar(sql.MAX), sqlQuery)
  request.input('expectedResult', sql.NVarChar(sql.MAX), normalizeMultiline(payload?.expectedResult))
  request.input('actualResult', sql.NVarChar(sql.MAX), normalizeMultiline(payload?.actualResult))
  request.input('status', sql.NVarChar(40), normalizeStatus(payload?.status))
  request.input('notes', sql.NVarChar(sql.MAX), normalizeMultiline(payload?.notes))
  request.input('userId', sql.NVarChar(120), auth?.userId || null)
}

router.get('/', async (req, res) => {
  try {
    await ensureDatabaseTestsSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Testes com banco requerem banco configurado.')

    const scope = resolveWorkspaceScope(req.auth, req.query.scope)
    const request = createRequest(pool)
    request.input('projectId', sql.Int, toNullableInt(req.query.projectId))
    request.input('moduleId', sql.Int, toNullableInt(req.query.moduleId))
    request.input('status', sql.NVarChar(40), normalizeString(req.query.status, 40))
    request.input('search', sql.NVarChar(250), normalizeString(req.query.search, 250))
    request.input('userId', sql.NVarChar(120), req.auth?.userId || '')
    request.input('scope', sql.NVarChar(20), scope)

    const result = await request.query(`
      SELECT d.*, p.Nome AS ProjectName, m.Nome AS ModuleName, u.Nome AS OwnerName
      FROM dbo.DatabaseTests d
      INNER JOIN dbo.Projetos p ON p.Id = d.ProjetoId
      LEFT JOIN dbo.Modulos m ON m.Id = d.ModuloId
      LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = d.CriadoPorUsuarioId
      WHERE (@projectId IS NULL OR d.ProjetoId = @projectId)
        AND (@moduleId IS NULL OR d.ModuloId = @moduleId)
        AND (@status = '' OR d.Status = @status)
        AND (
          @search = ''
          OR d.Nome LIKE '%' + @search + '%'
          OR d.Cenario LIKE '%' + @search + '%'
          OR d.Objetivo LIKE '%' + @search + '%'
          OR d.ConsultaSql LIKE '%' + @search + '%'
        )
        AND (@userId = '' OR @scope = 'all' OR d.CriadoPorUsuarioId = @userId)
      ORDER BY d.AtualizadoEm DESC
    `)

    return res.json(result.recordset.map(mapDatabaseTest))
  } catch (error) {
    return res.status(500).json({ message: error instanceof Error ? error.message : 'Nao foi possivel listar testes com banco.' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    await ensureDatabaseTestsSchema()
    return res.json(await loadDatabaseTest(req.params.id, req.auth))
  } catch (error) {
    return res.status(404).json({ message: error instanceof Error ? error.message : 'Teste com banco nao encontrado.' })
  }
})

router.post('/', async (req, res) => {
  try {
    await ensureDatabaseTestsSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Testes com banco requerem banco configurado.')

    const id = newId()
    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), id)
    bindDatabaseTestPayload(request, req.body, req.auth)

    await request.query(`
      INSERT INTO dbo.DatabaseTests
        (Id, ProjetoId, ModuloId, Nome, Cenario, Objetivo, Ambiente, ConsultaSql, ResultadoEsperado, ResultadoObtido, Status, Observacoes, CriadoPorUsuarioId)
      VALUES
        (@id, @projectId, @moduleId, @name, @scenario, @objective, @environment, @sqlQuery, @expectedResult, @actualResult, @status, @notes, @userId)
    `)

    return res.status(201).json(await loadDatabaseTest(id, req.auth))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel salvar o teste com banco.' })
  }
})

router.put('/:id', async (req, res) => {
  try {
    await ensureDatabaseTestsSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Testes com banco requerem banco configurado.')
    const current = await loadDatabaseTest(req.params.id, req.auth)

    const request = createRequest(pool)
    bindDatabaseTestPayload(request, req.body, req.auth, current.id)
    await request.query(`
      UPDATE dbo.DatabaseTests
      SET ProjetoId = @projectId,
          ModuloId = @moduleId,
          Nome = @name,
          Cenario = @scenario,
          Objetivo = @objective,
          Ambiente = @environment,
          ConsultaSql = @sqlQuery,
          ResultadoEsperado = @expectedResult,
          ResultadoObtido = @actualResult,
          Status = @status,
          Observacoes = @notes,
          AtualizadoEm = SYSDATETIME()
      WHERE Id = @id
    `)

    return res.json(await loadDatabaseTest(current.id, req.auth))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel atualizar o teste com banco.' })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    await ensureDatabaseTestsSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Testes com banco requerem banco configurado.')
    const current = await loadDatabaseTest(req.params.id, req.auth)

    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), current.id)
    await request.query('DELETE FROM dbo.DatabaseTests WHERE Id = @id')
    return res.json({ deleted: true, id: current.id })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel excluir o teste com banco.' })
  }
})

export default router

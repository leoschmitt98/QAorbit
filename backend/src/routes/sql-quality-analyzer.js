import crypto from 'node:crypto'
import { Router } from 'express'
import { canAccessOwnedRecord, resolveWorkspaceScope } from '../lib/auth.js'
import { analyzeSqlCapture, compareSqlQueries } from '../lib/sql-quality-analyzer.js'
import { createRequest, getPool, sql } from '../db.js'
import { ensureDatabaseExplorerSchema } from './database-explorer.js'

const router = Router()
const ENVIRONMENTS = ['Master', 'Hotfix', 'HML', 'Producao']
const SOURCES = ['Profiler', 'Extended Events', 'Manual']
const CAPTURE_STATUSES = ['recording', 'finalized', 'imported']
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

function newId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
}

function normalizeAllowed(value, allowed, fallback) {
  const normalized = normalizeString(value, 80)
  return allowed.includes(normalized) ? normalized : fallback
}

function escapeSqlLiteral(value) {
  return String(value ?? '').replace(/'/g, "''")
}

function safeSessionName(value) {
  const normalized = normalizeString(value, 100)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return normalized || `QAOrbit_SQL_${Date.now()}`
}

function buildExtendedEventsScripts(payload = {}) {
  const databaseName = normalizeString(payload.databaseName, 128)
  if (!databaseName) throw new Error('Informe o database para gerar os scripts.')
  const sessionName = safeSessionName(payload.sessionName)
  const minimumDurationMs = Math.max(0, Math.min(Number(payload.minimumDurationMs) || 0, 3_600_000))
  const minimumDurationMicroseconds = Math.round(minimumDurationMs * 1000)
  const escapedDatabase = escapeSqlLiteral(databaseName)

  const startScript = `-- Execute conscientemente no SSMS com permissao para Extended Events.
-- O QA Orbit nao executa este script automaticamente.
IF EXISTS (SELECT 1 FROM sys.server_event_sessions WHERE name = N'${sessionName}')
  DROP EVENT SESSION [${sessionName}] ON SERVER;
GO

CREATE EVENT SESSION [${sessionName}] ON SERVER
ADD EVENT sqlserver.rpc_completed(
  ACTION(sqlserver.client_app_name, sqlserver.client_hostname, sqlserver.database_name, sqlserver.session_id, sqlserver.sql_text, sqlserver.username)
  WHERE ([duration] >= ${minimumDurationMicroseconds} AND [sqlserver].[database_id] = DB_ID(N'${escapedDatabase}'))
),
ADD EVENT sqlserver.sql_batch_completed(
  ACTION(sqlserver.client_app_name, sqlserver.client_hostname, sqlserver.database_name, sqlserver.session_id, sqlserver.sql_text, sqlserver.username)
  WHERE ([duration] >= ${minimumDurationMicroseconds} AND [sqlserver].[database_id] = DB_ID(N'${escapedDatabase}'))
)
ADD TARGET package0.ring_buffer(SET max_memory = 4096)
WITH (MAX_MEMORY = 4096 KB, EVENT_RETENTION_MODE = ALLOW_SINGLE_EVENT_LOSS, TRACK_CAUSALITY = ON);
GO

ALTER EVENT SESSION [${sessionName}] ON SERVER STATE = START;
GO`

  const stopAndReadScript = `-- Leia o ring buffer, pare a sessao e copie o resultado para o QA Orbit.
DECLARE @TargetData XML;

SELECT @TargetData = TRY_CAST(t.target_data AS XML)
FROM sys.dm_xe_session_targets t
INNER JOIN sys.dm_xe_sessions s ON s.address = t.event_session_address
WHERE s.name = N'${sessionName}'
  AND t.target_name = N'ring_buffer';

IF EXISTS (SELECT 1 FROM sys.dm_xe_sessions WHERE name = N'${sessionName}')
  ALTER EVENT SESSION [${sessionName}] ON SERVER STATE = STOP;

SELECT
  event_data.value('(event/@timestamp)[1]', 'datetime2') AS CapturedAtUtc,
  event_data.value('(event/@name)[1]', 'nvarchar(120)') AS EventName,
  event_data.value('(event/data[@name="duration"]/value)[1]', 'bigint') / 1000.0 AS DurationMs,
  event_data.value('(event/data[@name="cpu_time"]/value)[1]', 'bigint') / 1000.0 AS CpuMs,
  event_data.value('(event/data[@name="logical_reads"]/value)[1]', 'bigint') AS Reads,
  event_data.value('(event/data[@name="writes"]/value)[1]', 'bigint') AS Writes,
  COALESCE(
    event_data.value('(event/action[@name="sql_text"]/value)[1]', 'nvarchar(max)'),
    event_data.value('(event/data[@name="statement"]/value)[1]', 'nvarchar(max)')
  ) AS Query
FROM @TargetData.nodes('//RingBufferTarget/event') AS captured(event_data)
ORDER BY CapturedAtUtc;
GO

-- Remova a sessao quando nao precisar mais dela:
-- DROP EVENT SESSION [${sessionName}] ON SERVER;
-- GO`

  return { sessionName, databaseName, minimumDurationMs, startScript, stopAndReadScript }
}

async function ensureSqlQualitySchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await ensureDatabaseExplorerSchema()
      const pool = await getPool()
      if (!pool) return

      await createRequest(pool).query(`
        IF OBJECT_ID('dbo.SqlQualityAnalyses', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.SqlQualityAnalyses (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            ProjetoId INT NOT NULL,
            SchemaId INT NULL,
            Nome NVARCHAR(250) NOT NULL,
            Ambiente NVARCHAR(40) NOT NULL,
            Origem NVARCHAR(80) NOT NULL,
            ConsultaCapturada NVARCHAR(MAX) NOT NULL,
            MetricasCapturadas NVARCHAR(MAX) NULL,
            CriadoPorUsuarioId NVARCHAR(120) NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityAnalyses_CriadoEm DEFAULT (SYSDATETIME()),
            AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityAnalyses_AtualizadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_SqlQualityAnalyses_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
            CONSTRAINT FK_SqlQualityAnalyses_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id)
          );

          CREATE INDEX IX_SqlQualityAnalyses_ProjetoAmbiente ON dbo.SqlQualityAnalyses (ProjetoId, Ambiente, AtualizadoEm DESC);
          CREATE INDEX IX_SqlQualityAnalyses_CriadoPorUsuarioId ON dbo.SqlQualityAnalyses (CriadoPorUsuarioId);
        END;

        IF OBJECT_ID('dbo.SqlQualityQueries', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.SqlQualityQueries (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            AnalysisId NVARCHAR(120) NOT NULL,
            Ordem INT NOT NULL,
            RawSql NVARCHAR(MAX) NOT NULL,
            NormalizedSql NVARCHAR(MAX) NOT NULL,
            QueryType NVARCHAR(20) NOT NULL,
            MainObjectName NVARCHAR(250) NULL,
            DurationMs FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_DurationMs DEFAULT (0),
            CpuMs FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_CpuMs DEFAULT (0),
            Reads FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_Reads DEFAULT (0),
            Writes FLOAT NOT NULL CONSTRAINT DF_SqlQualityQueries_Writes DEFAULT (0),
            RiskLevel NVARCHAR(20) NOT NULL,
            CONSTRAINT FK_SqlQualityQueries_Analysis FOREIGN KEY (AnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id) ON DELETE CASCADE
          );

          CREATE INDEX IX_SqlQualityQueries_AnalysisId ON dbo.SqlQualityQueries (AnalysisId, Ordem);
          CREATE INDEX IX_SqlQualityQueries_RiskLevel ON dbo.SqlQualityQueries (RiskLevel);
        END;

        IF OBJECT_ID('dbo.SqlQualityFindings', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.SqlQualityFindings (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            QueryId NVARCHAR(120) NOT NULL,
            FindingType NVARCHAR(80) NOT NULL,
            Severity NVARCHAR(20) NOT NULL,
            FieldName NVARCHAR(250) NULL,
            ExpectedType NVARCHAR(120) NULL,
            DetectedValue NVARCHAR(500) NULL,
            Message NVARCHAR(MAX) NOT NULL,
            Suggestion NVARCHAR(MAX) NULL,
            CONSTRAINT FK_SqlQualityFindings_Query FOREIGN KEY (QueryId) REFERENCES dbo.SqlQualityQueries (Id) ON DELETE CASCADE
          );

          CREATE INDEX IX_SqlQualityFindings_QueryId ON dbo.SqlQualityFindings (QueryId);
          CREATE INDEX IX_SqlQualityFindings_Severity ON dbo.SqlQualityFindings (Severity);
        END;

        IF OBJECT_ID('dbo.SqlQualityComparisons', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.SqlQualityComparisons (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            MasterAnalysisId NVARCHAR(120) NOT NULL,
            HotfixAnalysisId NVARCHAR(120) NOT NULL,
            MasterQueryId NVARCHAR(120) NOT NULL,
            HotfixQueryId NVARCHAR(120) NOT NULL,
            DurationDiffPercent FLOAT NOT NULL,
            ReadsDiffPercent FLOAT NOT NULL,
            CpuDiffPercent FLOAT NOT NULL,
            Status NVARCHAR(20) NOT NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityComparisons_CriadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_SqlQualityComparisons_MasterAnalysis FOREIGN KEY (MasterAnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id),
            CONSTRAINT FK_SqlQualityComparisons_HotfixAnalysis FOREIGN KEY (HotfixAnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id),
            CONSTRAINT FK_SqlQualityComparisons_MasterQuery FOREIGN KEY (MasterQueryId) REFERENCES dbo.SqlQualityQueries (Id),
            CONSTRAINT FK_SqlQualityComparisons_HotfixQuery FOREIGN KEY (HotfixQueryId) REFERENCES dbo.SqlQualityQueries (Id)
          );

          CREATE INDEX IX_SqlQualityComparisons_Analyses ON dbo.SqlQualityComparisons (MasterAnalysisId, HotfixAnalysisId);
        END;

        IF OBJECT_ID('dbo.SqlQualityCaptureSessions', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.SqlQualityCaptureSessions (
            Id NVARCHAR(120) NOT NULL PRIMARY KEY,
            ProjetoId INT NULL,
            Nome NVARCHAR(250) NOT NULL,
            Ambiente NVARCHAR(40) NOT NULL,
            DatabaseName NVARCHAR(128) NOT NULL,
            MinimumDurationMs INT NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_MinimumDurationMs DEFAULT (0),
            Status NVARCHAR(20) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_Status DEFAULT ('recording'),
            StartedAt DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_StartedAt DEFAULT (SYSDATETIME()),
            FinishedAt DATETIME2(0) NULL,
            RawSql NVARCHAR(MAX) NULL,
            RawMetrics NVARCHAR(MAX) NULL,
            AnalysisId NVARCHAR(120) NULL,
            CriadoPorUsuarioId NVARCHAR(120) NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_CriadoEm DEFAULT (SYSDATETIME()),
            AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_SqlQualityCaptureSessions_AtualizadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_SqlQualityCaptureSessions_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id),
            CONSTRAINT FK_SqlQualityCaptureSessions_Analysis FOREIGN KEY (AnalysisId) REFERENCES dbo.SqlQualityAnalyses (Id) ON DELETE SET NULL
          );

          CREATE INDEX IX_SqlQualityCaptureSessions_Status ON dbo.SqlQualityCaptureSessions (Status, StartedAt DESC);
          CREATE INDEX IX_SqlQualityCaptureSessions_CriadoPorUsuarioId ON dbo.SqlQualityCaptureSessions (CriadoPorUsuarioId);
        END;
      `)
    })().catch((error) => {
      schemaReadyPromise = null
      throw error
    })
  }
  return schemaReadyPromise
}

function mapCaptureSession(row) {
  return {
    id: row.Id,
    captureId: row.Id,
    projectId: row.ProjetoId ? String(row.ProjetoId) : '',
    projectName: row.ProjectName || '',
    name: row.Nome,
    environment: row.Ambiente,
    databaseName: row.DatabaseName,
    minimumDurationMs: row.MinimumDurationMs || 0,
    status: CAPTURE_STATUSES.includes(row.Status) ? row.Status : 'recording',
    startedAt: row.StartedAt ? new Date(row.StartedAt).toISOString() : null,
    finishedAt: row.FinishedAt ? new Date(row.FinishedAt).toISOString() : null,
    rawSql: row.RawSql || '',
    rawMetrics: row.RawMetrics || '',
    analysisId: row.AnalysisId || '',
    createdByUserId: row.CriadoPorUsuarioId || '',
    ownerName: row.OwnerName || '',
    createdAt: row.CriadoEm ? new Date(row.CriadoEm).toISOString() : null,
    updatedAt: row.AtualizadoEm ? new Date(row.AtualizadoEm).toISOString() : null,
  }
}

async function loadCaptureSession(captureId, auth) {
  const pool = await getPool()
  if (!pool) throw new Error('Captura SQL requer banco SQL Server configurado.')
  const request = createRequest(pool)
  request.input('id', sql.NVarChar(120), normalizeString(captureId, 120))
  const result = await request.query(`
    SELECT TOP 1 c.*, p.Nome AS ProjectName, u.Nome AS OwnerName
    FROM dbo.SqlQualityCaptureSessions c
    LEFT JOIN dbo.Projetos p ON p.Id = c.ProjetoId
    LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = c.CriadoPorUsuarioId
    WHERE c.Id = @id
  `)
  const row = result.recordset[0]
  if (!row) throw new Error('Sessao de captura SQL nao encontrada.')
  if (!canAccessOwnedRecord(auth, row.CriadoPorUsuarioId)) throw new Error('Acesso restrito a esta sessao de captura.')
  return mapCaptureSession(row)
}

async function loadSchemaColumns(schemaId, projectId) {
  const pool = await getPool()
  if (!pool) return { schemaId: null, columns: [] }

  const schemaRequest = createRequest(pool)
  schemaRequest.input('schemaId', sql.Int, schemaId)
  schemaRequest.input('projectId', sql.Int, projectId)
  const schemaResult = await schemaRequest.query(`
    SELECT TOP 1 Id
    FROM dbo.database_schemas
    WHERE (@schemaId IS NOT NULL AND Id = @schemaId)
       OR (@schemaId IS NULL AND ProjetoId = @projectId)
    ORDER BY CASE WHEN Id = @schemaId THEN 0 ELSE 1 END, AtualizadoEm DESC
  `)
  const resolvedSchemaId = schemaResult.recordset[0]?.Id || null
  if (!resolvedSchemaId) return { schemaId: null, columns: [] }

  const columnsRequest = createRequest(pool)
  columnsRequest.input('schemaId', sql.Int, resolvedSchemaId)
  const columnsResult = await columnsRequest.query(`
    SELECT c.NomeColuna AS name, c.TipoDado AS dataType, t.NomeTabela AS tableName, t.SchemaNome AS tableSchema
    FROM dbo.database_columns c
    INNER JOIN dbo.database_tables t ON t.Id = c.TableId
    WHERE t.SchemaId = @schemaId
  `)
  return { schemaId: resolvedSchemaId, columns: columnsResult.recordset }
}

function mapQuery(row, findings = []) {
  return {
    id: row.Id,
    analysisId: row.AnalysisId,
    order: row.Ordem,
    rawSql: row.RawSql,
    normalizedSql: row.NormalizedSql,
    queryType: row.QueryType,
    mainObjectName: row.MainObjectName || '',
    durationMs: Number(row.DurationMs || 0),
    cpuMs: Number(row.CpuMs || 0),
    reads: Number(row.Reads || 0),
    writes: Number(row.Writes || 0),
    riskLevel: row.RiskLevel,
    findings,
  }
}

function mapFinding(row) {
  return {
    id: row.Id,
    queryId: row.QueryId,
    findingType: row.FindingType,
    severity: row.Severity,
    fieldName: row.FieldName || '',
    expectedType: row.ExpectedType || '',
    detectedValue: row.DetectedValue || '',
    message: row.Message,
    suggestion: row.Suggestion || '',
  }
}

function mapAnalysis(row) {
  return {
    id: row.Id,
    projectId: row.ProjetoId ? String(row.ProjetoId) : '',
    projectName: row.ProjectName || '',
    schemaId: row.SchemaId ? String(row.SchemaId) : '',
    schemaName: row.SchemaName || '',
    name: row.Nome,
    environment: row.Ambiente,
    source: row.Origem,
    rawSql: row.ConsultaCapturada || '',
    rawMetrics: row.MetricasCapturadas || '',
    createdByUserId: row.CriadoPorUsuarioId || '',
    ownerName: row.OwnerName || '',
    createdAt: row.CriadoEm ? new Date(row.CriadoEm).toISOString() : null,
    updatedAt: row.AtualizadoEm ? new Date(row.AtualizadoEm).toISOString() : null,
    totalQueries: row.TotalQueries || 0,
    criticalQueries: row.CriticalQueries || 0,
    totalFindings: row.TotalFindings || 0,
  }
}

async function loadAnalysis(analysisId, auth) {
  const pool = await getPool()
  if (!pool) throw new Error('SQL Quality Analyzer requer banco SQL Server configurado.')

  const request = createRequest(pool)
  request.input('id', sql.NVarChar(120), normalizeString(analysisId, 120))
  const result = await request.query(`
    SELECT TOP 1 a.*, p.Nome AS ProjectName, s.Nome AS SchemaName, u.Nome AS OwnerName,
      (SELECT COUNT(1) FROM dbo.SqlQualityQueries q WHERE q.AnalysisId = a.Id) AS TotalQueries,
      (SELECT COUNT(1) FROM dbo.SqlQualityQueries q WHERE q.AnalysisId = a.Id AND q.RiskLevel = 'critical') AS CriticalQueries,
      (SELECT COUNT(1) FROM dbo.SqlQualityFindings f INNER JOIN dbo.SqlQualityQueries q ON q.Id = f.QueryId WHERE q.AnalysisId = a.Id) AS TotalFindings
    FROM dbo.SqlQualityAnalyses a
    INNER JOIN dbo.Projetos p ON p.Id = a.ProjetoId
    LEFT JOIN dbo.database_schemas s ON s.Id = a.SchemaId
    LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = a.CriadoPorUsuarioId
    WHERE a.Id = @id
  `)
  const row = result.recordset[0]
  if (!row) throw new Error('Analise SQL nao encontrada.')
  if (!canAccessOwnedRecord(auth, row.CriadoPorUsuarioId)) throw new Error('Acesso restrito a esta analise SQL.')

  const queriesRequest = createRequest(pool)
  queriesRequest.input('id', sql.NVarChar(120), row.Id)
  const queriesResult = await queriesRequest.query(`
    SELECT q.*, f.Id AS FindingId, f.FindingType, f.Severity, f.FieldName, f.ExpectedType,
      f.DetectedValue, f.Message, f.Suggestion
    FROM dbo.SqlQualityQueries q
    LEFT JOIN dbo.SqlQualityFindings f ON f.QueryId = q.Id
    WHERE q.AnalysisId = @id
    ORDER BY q.Ordem, f.Severity DESC
  `)

  const queries = []
  const queryMap = new Map()
  for (const queryRow of queriesResult.recordset) {
    if (!queryMap.has(queryRow.Id)) {
      const query = mapQuery(queryRow, [])
      queryMap.set(queryRow.Id, query)
      queries.push(query)
    }
    if (queryRow.FindingId) {
      queryMap.get(queryRow.Id).findings.push(mapFinding({
        Id: queryRow.FindingId,
        QueryId: queryRow.Id,
        FindingType: queryRow.FindingType,
        Severity: queryRow.Severity,
        FieldName: queryRow.FieldName,
        ExpectedType: queryRow.ExpectedType,
        DetectedValue: queryRow.DetectedValue,
        Message: queryRow.Message,
        Suggestion: queryRow.Suggestion,
      }))
    }
  }

  return { ...mapAnalysis(row), queries }
}

async function persistAnalysis(payload, auth) {
  const projectId = toNullableInt(payload?.projectId)
  const requestedSchemaId = toNullableInt(payload?.schemaId)
  const name = normalizeString(payload?.name, 250)
  const rawSql = normalizeMultiline(payload?.rawSql)
  const rawMetrics = normalizeMultiline(payload?.rawMetrics)
  if (!projectId || !name || !rawSql) throw new Error('Nome, projeto e consultas SQL sao obrigatorios.')

  const environment = normalizeAllowed(payload?.environment, ENVIRONMENTS, 'Master')
  const source = normalizeAllowed(payload?.source, SOURCES, 'Manual')
  const schema = await loadSchemaColumns(requestedSchemaId, projectId)
  const analyzedQueries = analyzeSqlCapture({ rawSql, rawMetrics, schemaColumns: schema.columns })
  if (!analyzedQueries.length) throw new Error('Nenhuma consulta SQL valida foi identificada.')

  const pool = await getPool()
  if (!pool) throw new Error('SQL Quality Analyzer requer banco SQL Server configurado.')
  const transaction = new sql.Transaction(pool)
  await transaction.begin()

  try {
    const analysisId = newId('sql-analysis')
    const analysisRequest = new sql.Request(transaction)
    analysisRequest.input('id', sql.NVarChar(120), analysisId)
    analysisRequest.input('projectId', sql.Int, projectId)
    analysisRequest.input('schemaId', sql.Int, schema.schemaId)
    analysisRequest.input('name', sql.NVarChar(250), name)
    analysisRequest.input('environment', sql.NVarChar(40), environment)
    analysisRequest.input('source', sql.NVarChar(80), source)
    analysisRequest.input('rawSql', sql.NVarChar(sql.MAX), rawSql)
    analysisRequest.input('rawMetrics', sql.NVarChar(sql.MAX), rawMetrics)
    analysisRequest.input('userId', sql.NVarChar(120), auth?.userId || null)
    await analysisRequest.query(`
      INSERT INTO dbo.SqlQualityAnalyses
        (Id, ProjetoId, SchemaId, Nome, Ambiente, Origem, ConsultaCapturada, MetricasCapturadas, CriadoPorUsuarioId)
      VALUES
        (@id, @projectId, @schemaId, @name, @environment, @source, @rawSql, @rawMetrics, @userId)
    `)

    for (let index = 0; index < analyzedQueries.length; index += 1) {
      const query = analyzedQueries[index]
      const queryId = newId('sql-query')
      const queryRequest = new sql.Request(transaction)
      queryRequest.input('id', sql.NVarChar(120), queryId)
      queryRequest.input('analysisId', sql.NVarChar(120), analysisId)
      queryRequest.input('order', sql.Int, index + 1)
      queryRequest.input('rawSql', sql.NVarChar(sql.MAX), query.rawSql)
      queryRequest.input('normalizedSql', sql.NVarChar(sql.MAX), query.normalizedSql)
      queryRequest.input('queryType', sql.NVarChar(20), query.queryType)
      queryRequest.input('mainObjectName', sql.NVarChar(250), query.mainObjectName || null)
      queryRequest.input('durationMs', sql.Float, query.durationMs)
      queryRequest.input('cpuMs', sql.Float, query.cpuMs)
      queryRequest.input('reads', sql.Float, query.reads)
      queryRequest.input('writes', sql.Float, query.writes)
      queryRequest.input('riskLevel', sql.NVarChar(20), query.riskLevel)
      await queryRequest.query(`
        INSERT INTO dbo.SqlQualityQueries
          (Id, AnalysisId, Ordem, RawSql, NormalizedSql, QueryType, MainObjectName, DurationMs, CpuMs, Reads, Writes, RiskLevel)
        VALUES
          (@id, @analysisId, @order, @rawSql, @normalizedSql, @queryType, @mainObjectName, @durationMs, @cpuMs, @reads, @writes, @riskLevel)
      `)

      for (const item of query.findings) {
        const findingRequest = new sql.Request(transaction)
        findingRequest.input('id', sql.NVarChar(120), newId('sql-finding'))
        findingRequest.input('queryId', sql.NVarChar(120), queryId)
        findingRequest.input('findingType', sql.NVarChar(80), item.findingType)
        findingRequest.input('severity', sql.NVarChar(20), item.severity)
        findingRequest.input('fieldName', sql.NVarChar(250), item.fieldName || null)
        findingRequest.input('expectedType', sql.NVarChar(120), item.expectedType || null)
        findingRequest.input('detectedValue', sql.NVarChar(500), item.detectedValue || null)
        findingRequest.input('message', sql.NVarChar(sql.MAX), item.message)
        findingRequest.input('suggestion', sql.NVarChar(sql.MAX), item.suggestion || null)
        await findingRequest.query(`
          INSERT INTO dbo.SqlQualityFindings
            (Id, QueryId, FindingType, Severity, FieldName, ExpectedType, DetectedValue, Message, Suggestion)
          VALUES
            (@id, @queryId, @findingType, @severity, @fieldName, @expectedType, @detectedValue, @message, @suggestion)
        `)
      }
    }

    await transaction.commit()
    return loadAnalysis(analysisId, auth)
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

router.get('/', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const pool = await getPool()
    if (!pool) throw new Error('SQL Quality Analyzer requer banco SQL Server configurado.')
    const scope = resolveWorkspaceScope(req.auth, req.query.scope)
    const request = createRequest(pool)
    request.input('projectId', sql.Int, toNullableInt(req.query.projectId))
    request.input('environment', sql.NVarChar(40), normalizeString(req.query.environment, 40))
    request.input('search', sql.NVarChar(250), normalizeString(req.query.search, 250))
    request.input('scope', sql.NVarChar(20), scope)
    request.input('userId', sql.NVarChar(120), req.auth?.userId || '')
    const result = await request.query(`
      SELECT a.*, p.Nome AS ProjectName, s.Nome AS SchemaName, u.Nome AS OwnerName,
        (SELECT COUNT(1) FROM dbo.SqlQualityQueries q WHERE q.AnalysisId = a.Id) AS TotalQueries,
        (SELECT COUNT(1) FROM dbo.SqlQualityQueries q WHERE q.AnalysisId = a.Id AND q.RiskLevel = 'critical') AS CriticalQueries,
        (SELECT COUNT(1) FROM dbo.SqlQualityFindings f INNER JOIN dbo.SqlQualityQueries q ON q.Id = f.QueryId WHERE q.AnalysisId = a.Id) AS TotalFindings
      FROM dbo.SqlQualityAnalyses a
      INNER JOIN dbo.Projetos p ON p.Id = a.ProjetoId
      LEFT JOIN dbo.database_schemas s ON s.Id = a.SchemaId
      LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = a.CriadoPorUsuarioId
      WHERE (@projectId IS NULL OR a.ProjetoId = @projectId)
        AND (@environment = '' OR a.Ambiente = @environment)
        AND (@search = '' OR a.Nome LIKE '%' + @search + '%' OR p.Nome LIKE '%' + @search + '%')
        AND (@scope = 'all' OR a.CriadoPorUsuarioId = @userId)
      ORDER BY a.AtualizadoEm DESC
    `)
    return res.json(result.recordset.map(mapAnalysis))
  } catch (error) {
    return res.status(500).json({ message: error instanceof Error ? error.message : 'Nao foi possivel listar analises SQL.' })
  }
})

router.post('/capture-scripts', async (req, res) => {
  try {
    return res.json(buildExtendedEventsScripts(req.body))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel gerar os scripts de captura.' })
  }
})

router.get('/capture-sessions', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const pool = await getPool()
    if (!pool) throw new Error('Captura SQL requer banco SQL Server configurado.')
    const scope = resolveWorkspaceScope(req.auth, req.query.scope)
    const request = createRequest(pool)
    request.input('scope', sql.NVarChar(20), scope)
    request.input('userId', sql.NVarChar(120), req.auth?.userId || '')
    const result = await request.query(`
      SELECT c.*, p.Nome AS ProjectName, u.Nome AS OwnerName
      FROM dbo.SqlQualityCaptureSessions c
      LEFT JOIN dbo.Projetos p ON p.Id = c.ProjetoId
      LEFT JOIN dbo.UsuariosQaOrbit u ON u.UserId = c.CriadoPorUsuarioId
      WHERE @scope = 'all' OR c.CriadoPorUsuarioId = @userId
      ORDER BY c.StartedAt DESC
    `)
    return res.json(result.recordset.map(mapCaptureSession))
  } catch (error) {
    return res.status(500).json({ message: error instanceof Error ? error.message : 'Nao foi possivel listar sessoes de captura.' })
  }
})

router.post('/capture-sessions', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const pool = await getPool()
    if (!pool) throw new Error('Captura SQL requer banco SQL Server configurado.')
    const name = normalizeString(req.body?.name, 250)
    const databaseName = normalizeString(req.body?.databaseName, 128)
    if (!name || !databaseName) throw new Error('Nome da sessao e database sao obrigatorios.')

    const captureId = newId('sql-capture')
    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), captureId)
    request.input('projectId', sql.Int, toNullableInt(req.body?.projectId))
    request.input('name', sql.NVarChar(250), name)
    request.input('environment', sql.NVarChar(40), normalizeAllowed(req.body?.environment, ENVIRONMENTS, 'HML'))
    request.input('databaseName', sql.NVarChar(128), databaseName)
    request.input('minimumDurationMs', sql.Int, Math.max(0, Math.min(Number(req.body?.minimumDurationMs) || 0, 3_600_000)))
    request.input('userId', sql.NVarChar(120), req.auth?.userId || null)
    await request.query(`
      INSERT INTO dbo.SqlQualityCaptureSessions
        (Id, ProjetoId, Nome, Ambiente, DatabaseName, MinimumDurationMs, Status, CriadoPorUsuarioId)
      VALUES
        (@id, @projectId, @name, @environment, @databaseName, @minimumDurationMs, 'recording', @userId)
    `)
    return res.status(201).json(await loadCaptureSession(captureId, req.auth))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel iniciar a captura SQL.' })
  }
})

router.post('/capture-sessions/:id/finalize', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const current = await loadCaptureSession(req.params.id, req.auth)
    if (current.status !== 'recording') return res.json(current)
    const pool = await getPool()
    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), current.id)
    await request.query(`
      UPDATE dbo.SqlQualityCaptureSessions
      SET Status = 'finalized', FinishedAt = SYSDATETIME(), AtualizadoEm = SYSDATETIME()
      WHERE Id = @id
    `)
    return res.json(await loadCaptureSession(current.id, req.auth))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel finalizar a captura SQL.' })
  }
})

router.post('/capture-sessions/:id/import', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const current = await loadCaptureSession(req.params.id, req.auth)
    const rawSql = normalizeMultiline(req.body?.rawSql)
    const rawMetrics = normalizeMultiline(req.body?.rawMetrics)
    const projectId = req.body?.projectId || current.projectId
    if (!rawSql) throw new Error('Cole as consultas capturadas antes de importar.')
    if (!toNullableInt(projectId)) throw new Error('Selecione um projeto para criar a analise relacionada.')

    const analysis = await persistAnalysis({
      name: normalizeString(req.body?.analysisName, 250) || current.name,
      projectId,
      schemaId: req.body?.schemaId,
      environment: current.environment,
      source: 'Extended Events',
      rawSql,
      rawMetrics,
    }, req.auth)

    const pool = await getPool()
    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), current.id)
    request.input('projectId', sql.Int, toNullableInt(projectId))
    request.input('rawSql', sql.NVarChar(sql.MAX), rawSql)
    request.input('rawMetrics', sql.NVarChar(sql.MAX), rawMetrics)
    request.input('analysisId', sql.NVarChar(120), analysis.id)
    await request.query(`
      UPDATE dbo.SqlQualityCaptureSessions
      SET ProjetoId = @projectId,
          RawSql = @rawSql,
          RawMetrics = @rawMetrics,
          AnalysisId = @analysisId,
          Status = 'imported',
          FinishedAt = COALESCE(FinishedAt, SYSDATETIME()),
          AtualizadoEm = SYSDATETIME()
      WHERE Id = @id
    `)

    return res.json({ session: await loadCaptureSession(current.id, req.auth), analysis })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel importar o resultado da captura.' })
  }
})

router.post('/analyze', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const projectId = toNullableInt(req.body?.projectId)
    const schema = await loadSchemaColumns(toNullableInt(req.body?.schemaId), projectId)
    return res.json({
      schemaId: schema.schemaId ? String(schema.schemaId) : '',
      queries: analyzeSqlCapture({
        rawSql: normalizeMultiline(req.body?.rawSql),
        rawMetrics: normalizeMultiline(req.body?.rawMetrics),
        schemaColumns: schema.columns,
      }),
    })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel analisar as consultas.' })
  }
})

router.post('/compare', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const master = await loadAnalysis(req.body?.masterAnalysisId, req.auth)
    const hotfix = await loadAnalysis(req.body?.hotfixAnalysisId, req.auth)
    if (master.projectId !== hotfix.projectId) throw new Error('As analises precisam pertencer ao mesmo projeto.')
    if (master.environment !== 'Master') throw new Error('A primeira analise precisa ser do ambiente Master.')
    if (!['Hotfix', 'HML'].includes(hotfix.environment)) throw new Error('A segunda analise precisa ser Hotfix ou HML.')

    const comparisons = compareSqlQueries(master.queries, hotfix.queries)
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)
    await transaction.begin()
    try {
      const deleteRequest = new sql.Request(transaction)
      deleteRequest.input('masterAnalysisId', sql.NVarChar(120), master.id)
      deleteRequest.input('hotfixAnalysisId', sql.NVarChar(120), hotfix.id)
      await deleteRequest.query(`
        DELETE FROM dbo.SqlQualityComparisons
        WHERE MasterAnalysisId = @masterAnalysisId AND HotfixAnalysisId = @hotfixAnalysisId
      `)

      for (const comparison of comparisons) {
        const request = new sql.Request(transaction)
        request.input('id', sql.NVarChar(120), newId('sql-comparison'))
        request.input('masterAnalysisId', sql.NVarChar(120), master.id)
        request.input('hotfixAnalysisId', sql.NVarChar(120), hotfix.id)
        request.input('masterQueryId', sql.NVarChar(120), comparison.masterQueryId)
        request.input('hotfixQueryId', sql.NVarChar(120), comparison.hotfixQueryId)
        request.input('durationDiffPercent', sql.Float, comparison.durationDiffPercent)
        request.input('readsDiffPercent', sql.Float, comparison.readsDiffPercent)
        request.input('cpuDiffPercent', sql.Float, comparison.cpuDiffPercent)
        request.input('status', sql.NVarChar(20), comparison.status)
        await request.query(`
          INSERT INTO dbo.SqlQualityComparisons
            (Id, MasterAnalysisId, HotfixAnalysisId, MasterQueryId, HotfixQueryId, DurationDiffPercent, ReadsDiffPercent, CpuDiffPercent, Status)
          VALUES
            (@id, @masterAnalysisId, @hotfixAnalysisId, @masterQueryId, @hotfixQueryId, @durationDiffPercent, @readsDiffPercent, @cpuDiffPercent, @status)
        `)
      }
      await transaction.commit()
    } catch (error) {
      await transaction.rollback()
      throw error
    }

    return res.json({
      masterAnalysis: master,
      hotfixAnalysis: hotfix,
      comparisons,
      summary: {
        total: comparisons.length,
        improved: comparisons.filter((item) => item.status === 'improved').length,
        worsened: comparisons.filter((item) => item.status === 'worsened').length,
        equal: comparisons.filter((item) => item.status === 'equal').length,
      },
    })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel comparar as analises.' })
  }
})

router.post('/', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    return res.status(201).json(await persistAnalysis(req.body, req.auth))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel criar a analise SQL.' })
  }
})

router.get('/:id/findings', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const analysis = await loadAnalysis(req.params.id, req.auth)
    return res.json(analysis.queries.flatMap((query) => query.findings))
  } catch (error) {
    return res.status(404).json({ message: error instanceof Error ? error.message : 'Findings nao encontrados.' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    return res.json(await loadAnalysis(req.params.id, req.auth))
  } catch (error) {
    return res.status(404).json({ message: error instanceof Error ? error.message : 'Analise SQL nao encontrada.' })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    await ensureSqlQualitySchema()
    const current = await loadAnalysis(req.params.id, req.auth)
    const pool = await getPool()
    const request = createRequest(pool)
    request.input('id', sql.NVarChar(120), current.id)
    await request.query(`
      DELETE FROM dbo.SqlQualityComparisons WHERE MasterAnalysisId = @id OR HotfixAnalysisId = @id;
      DELETE FROM dbo.SqlQualityAnalyses WHERE Id = @id;
    `)
    return res.json({ deleted: true, id: current.id })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel excluir a analise SQL.' })
  }
})

export default router

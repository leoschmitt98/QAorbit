import { Router } from 'express'
import { createRequest, getPool, sql } from '../db.js'

const router = Router()
const MAX_IMPORT_BYTES = 2 * 1024 * 1024
const DATABASE_TYPES = ['sqlserver', 'mysql', 'postgres', 'generic']
const ALLOWED_FILTER_OPERATORS = ['=', '<>', '!=', '>', '>=', '<', '<=', 'LIKE']

let schemaReadyPromise

function normalizeString(value, limit = 0) {
  const normalized = String(value ?? '').trim()
  return limit > 0 ? normalized.slice(0, limit) : normalized
}

function normalizeDatabaseType(value) {
  const normalized = normalizeString(value, 40).toLowerCase()
  return DATABASE_TYPES.includes(normalized) ? normalized : 'generic'
}

function toNullableInt(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null
}

function normalizeBool(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (typeof value === 'string') return ['true', '1', 'sim', 'yes'].includes(value.toLowerCase())
  return fallback
}

function normalizeSearchText(value) {
  return normalizeString(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

function quoteIdentifier(value) {
  const normalized = normalizeString(value)
  if (!normalized) throw new Error('Identificador invalido.')
  return `[${normalized.replace(/]/g, ']]')}]`
}

function qualifiedTableName(table) {
  return table.schemaName ? `${quoteIdentifier(table.schemaName)}.${quoteIdentifier(table.name)}` : quoteIdentifier(table.name)
}

function sqlValue(value) {
  if (value === null || value === undefined || String(value).toLowerCase() === 'null') return 'NULL'
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return value ? '1' : '0'
  return `'${String(value).replace(/'/g, "''")}'`
}

function mapSchema(row) {
  return {
    id: row.Id,
    name: row.Nome,
    description: row.Descricao || '',
    projectId: row.ProjetoId ? String(row.ProjetoId) : '',
    databaseType: row.BancoTipo || 'generic',
    totalTables: row.TotalTables || 0,
    totalColumns: row.TotalColumns || 0,
    totalRelationships: row.TotalRelationships || 0,
    createdAt: row.CriadoEm ? new Date(row.CriadoEm).toISOString() : null,
    updatedAt: row.AtualizadoEm ? new Date(row.AtualizadoEm).toISOString() : null,
  }
}

function mapTable(row) {
  return {
    id: row.Id,
    schemaId: row.SchemaId,
    name: row.NomeTabela,
    schemaName: row.SchemaNome || '',
    description: row.Descricao || '',
    columnCount: row.ColumnCount || 0,
    relationshipCount: row.RelationshipCount || 0,
    createdAt: row.CriadoEm ? new Date(row.CriadoEm).toISOString() : null,
  }
}

function mapColumn(row) {
  return {
    id: row.Id,
    tableId: row.TableId,
    name: row.NomeColuna,
    dataType: row.TipoDado || '',
    length: row.Tamanho ?? null,
    nullable: Boolean(row.PermiteNulo),
    primaryKey: Boolean(row.IsPrimaryKey),
    foreignKey: Boolean(row.IsForeignKey),
    ordinalPosition: row.OrdinalPosition ?? null,
  }
}

function mapRelationship(row) {
  return {
    id: row.Id,
    schemaId: row.SchemaId,
    fromTableId: row.TabelaOrigemId,
    fromColumnId: row.ColunaOrigemId,
    toTableId: row.TabelaDestinoId,
    toColumnId: row.ColunaDestinoId,
    fromTable: row.FromTable,
    fromSchema: row.FromSchema || '',
    fromColumn: row.FromColumn,
    toTable: row.ToTable,
    toSchema: row.ToSchema || '',
    toColumn: row.ToColumn,
    constraintName: row.NomeConstraint || '',
    relationType: row.TipoRelacao || '',
  }
}

export async function ensureDatabaseExplorerSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = await getPool()
      if (!pool) return

      await createRequest(pool).query(`
        IF OBJECT_ID('dbo.database_schemas', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.database_schemas (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            Nome NVARCHAR(250) NOT NULL,
            Descricao NVARCHAR(MAX) NULL,
            ProjetoId INT NULL,
            BancoTipo NVARCHAR(40) NOT NULL CONSTRAINT DF_database_schemas_BancoTipo DEFAULT ('generic'),
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_schemas_CriadoEm DEFAULT (SYSDATETIME()),
            AtualizadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_schemas_AtualizadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_database_schemas_Projetos FOREIGN KEY (ProjetoId) REFERENCES dbo.Projetos (Id)
          );

          CREATE INDEX IX_database_schemas_Nome ON dbo.database_schemas (Nome);
          CREATE INDEX IX_database_schemas_ProjetoId ON dbo.database_schemas (ProjetoId);
        END;

        IF OBJECT_ID('dbo.database_tables', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.database_tables (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            SchemaId INT NOT NULL,
            NomeTabela NVARCHAR(250) NOT NULL,
            SchemaNome NVARCHAR(120) NULL,
            Descricao NVARCHAR(MAX) NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_tables_CriadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_database_tables_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE
          );

          CREATE UNIQUE INDEX UX_database_tables_Schema_Nome ON dbo.database_tables (SchemaId, SchemaNome, NomeTabela);
          CREATE INDEX IX_database_tables_SchemaId ON dbo.database_tables (SchemaId);
        END;

        IF OBJECT_ID('dbo.database_columns', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.database_columns (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            TableId INT NOT NULL,
            NomeColuna NVARCHAR(250) NOT NULL,
            TipoDado NVARCHAR(120) NOT NULL,
            Tamanho INT NULL,
            PermiteNulo BIT NOT NULL CONSTRAINT DF_database_columns_PermiteNulo DEFAULT (1),
            IsPrimaryKey BIT NOT NULL CONSTRAINT DF_database_columns_IsPrimaryKey DEFAULT (0),
            IsForeignKey BIT NOT NULL CONSTRAINT DF_database_columns_IsForeignKey DEFAULT (0),
            OrdinalPosition INT NULL,
            CONSTRAINT FK_database_columns_Table FOREIGN KEY (TableId) REFERENCES dbo.database_tables (Id) ON DELETE CASCADE
          );

          CREATE UNIQUE INDEX UX_database_columns_Table_Nome ON dbo.database_columns (TableId, NomeColuna);
          CREATE INDEX IX_database_columns_TableId ON dbo.database_columns (TableId);
        END;

        IF OBJECT_ID('dbo.database_relationships', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.database_relationships (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            SchemaId INT NOT NULL,
            TabelaOrigemId INT NOT NULL,
            ColunaOrigemId INT NOT NULL,
            TabelaDestinoId INT NOT NULL,
            ColunaDestinoId INT NOT NULL,
            NomeConstraint NVARCHAR(250) NULL,
            TipoRelacao NVARCHAR(80) NULL,
            CONSTRAINT FK_database_relationships_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE,
            CONSTRAINT FK_database_relationships_TabelaOrigem FOREIGN KEY (TabelaOrigemId) REFERENCES dbo.database_tables (Id),
            CONSTRAINT FK_database_relationships_ColunaOrigem FOREIGN KEY (ColunaOrigemId) REFERENCES dbo.database_columns (Id),
            CONSTRAINT FK_database_relationships_TabelaDestino FOREIGN KEY (TabelaDestinoId) REFERENCES dbo.database_tables (Id),
            CONSTRAINT FK_database_relationships_ColunaDestino FOREIGN KEY (ColunaDestinoId) REFERENCES dbo.database_columns (Id)
          );

          CREATE INDEX IX_database_relationships_SchemaId ON dbo.database_relationships (SchemaId);
          CREATE INDEX IX_database_relationships_Origem ON dbo.database_relationships (TabelaOrigemId, ColunaOrigemId);
          CREATE INDEX IX_database_relationships_Destino ON dbo.database_relationships (TabelaDestinoId, ColunaDestinoId);
        END;

        IF OBJECT_ID('dbo.database_imports', 'U') IS NULL
        BEGIN
          CREATE TABLE dbo.database_imports (
            Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            SchemaId INT NOT NULL,
            NomeArquivo NVARCHAR(260) NOT NULL,
            TipoArquivo NVARCHAR(40) NOT NULL,
            Status NVARCHAR(40) NOT NULL,
            MensagemErro NVARCHAR(MAX) NULL,
            CriadoEm DATETIME2(0) NOT NULL CONSTRAINT DF_database_imports_CriadoEm DEFAULT (SYSDATETIME()),
            CONSTRAINT FK_database_imports_Schema FOREIGN KEY (SchemaId) REFERENCES dbo.database_schemas (Id) ON DELETE CASCADE
          );

          CREATE INDEX IX_database_imports_SchemaId ON dbo.database_imports (SchemaId, CriadoEm DESC);
        END;
      `)
    })().catch((error) => {
      schemaReadyPromise = null
      throw error
    })
  }

  return schemaReadyPromise
}

function parseImportPayload(payload) {
  const raw = payload?.schema && typeof payload.schema === 'object' ? payload.schema : payload
  if (!raw || typeof raw !== 'object') throw new Error('JSON de schema invalido.')

  const serializedSize = Buffer.byteLength(JSON.stringify(raw), 'utf8')
  if (serializedSize > MAX_IMPORT_BYTES) {
    throw new Error('Schema muito grande para esta versao. Limite o JSON a 2 MB.')
  }

  const name = normalizeString(payload?.name || raw.name, 250)
  if (!name) throw new Error('Nome do schema e obrigatorio.')

  if (!Array.isArray(raw.tables) || raw.tables.length === 0) {
    throw new Error('Informe pelo menos uma tabela no JSON.')
  }

  const tables = []
  const tableKeys = new Set()
  raw.tables.forEach((table, tableIndex) => {
    const tableName = normalizeString(table?.name, 250)
    if (!tableName) throw new Error(`Tabela sem nome na posicao ${tableIndex + 1}.`)
    if (!Array.isArray(table.columns) || table.columns.length === 0) {
      throw new Error(`Tabela ${tableName} precisa ter ao menos uma coluna.`)
    }

    const schemaName = normalizeString(table?.schema, 120)
    const key = `${schemaName.toLowerCase()}::${tableName.toLowerCase()}`
    if (tableKeys.has(key)) return
    tableKeys.add(key)

    const columnKeys = new Set()
    const columns = []
    table.columns.forEach((column, columnIndex) => {
      const columnName = normalizeString(column?.name, 250)
      if (!columnName) throw new Error(`Coluna sem nome na tabela ${tableName}.`)
      const columnKey = columnName.toLowerCase()
      if (columnKeys.has(columnKey)) return
      columnKeys.add(columnKey)
      columns.push({
        name: columnName,
        dataType: normalizeString(column?.type || column?.dataType, 120) || 'unknown',
        length: toNullableInt(column?.length || column?.size),
        nullable: normalizeBool(column?.nullable, true),
        primaryKey: normalizeBool(column?.primaryKey || column?.isPrimaryKey, false),
        foreignKey: normalizeBool(column?.foreignKey || column?.isForeignKey, false),
        ordinalPosition: toNullableInt(column?.ordinalPosition) || columnIndex + 1,
      })
    })
    tables.push({ name: tableName, schemaName, description: normalizeString(table?.description), columns })
  })

  const relationships = Array.isArray(raw.relationships)
    ? raw.relationships.map((relationship) => ({
        fromTable: normalizeString(relationship?.fromTable, 250),
        fromColumn: normalizeString(relationship?.fromColumn, 250),
        toTable: normalizeString(relationship?.toTable, 250),
        toColumn: normalizeString(relationship?.toColumn, 250),
        constraintName: normalizeString(relationship?.constraintName || relationship?.name, 250),
        relationType: normalizeString(relationship?.relationType || relationship?.type, 80),
      })).filter((relationship) => (
        relationship.fromTable && relationship.fromColumn && relationship.toTable && relationship.toColumn
      ))
    : []

  return {
    name,
    description: normalizeString(payload?.description || raw.description),
    projectId: toNullableInt(payload?.projectId || raw.projectId),
    databaseType: normalizeDatabaseType(payload?.databaseType || raw.databaseType),
    fileName: normalizeString(payload?.fileName, 260) || `${name}.json`,
    tables,
    relationships,
  }
}

async function getSchemaSummary(schemaId) {
  const pool = await getPool()
  const request = createRequest(pool)
  request.input('id', sql.Int, schemaId)
  const result = await request.query(`
    SELECT TOP 1 s.*,
      (SELECT COUNT(1) FROM dbo.database_tables t WHERE t.SchemaId = s.Id) AS TotalTables,
      (SELECT COUNT(1) FROM dbo.database_columns c INNER JOIN dbo.database_tables t ON t.Id = c.TableId WHERE t.SchemaId = s.Id) AS TotalColumns,
      (SELECT COUNT(1) FROM dbo.database_relationships r WHERE r.SchemaId = s.Id) AS TotalRelationships
    FROM dbo.database_schemas s
    WHERE s.Id = @id
  `)
  const schema = result.recordset[0]
  if (!schema) throw new Error('Schema nao encontrado.')
  return mapSchema(schema)
}

async function listSchemaTables(schemaId) {
  const pool = await getPool()
  const request = createRequest(pool)
  request.input('schemaId', sql.Int, schemaId)
  const result = await request.query(`
    SELECT t.*,
      (SELECT COUNT(1) FROM dbo.database_columns c WHERE c.TableId = t.Id) AS ColumnCount,
      (SELECT COUNT(1) FROM dbo.database_relationships r WHERE r.TabelaOrigemId = t.Id OR r.TabelaDestinoId = t.Id) AS RelationshipCount
    FROM dbo.database_tables t
    WHERE t.SchemaId = @schemaId
    ORDER BY COALESCE(t.SchemaNome, ''), t.NomeTabela
  `)
  return result.recordset.map(mapTable)
}

async function listSchemaRelationships(schemaId) {
  const pool = await getPool()
  const request = createRequest(pool)
  request.input('schemaId', sql.Int, schemaId)
  const result = await request.query(`
    SELECT r.*,
      ft.NomeTabela AS FromTable, ft.SchemaNome AS FromSchema, fc.NomeColuna AS FromColumn,
      tt.NomeTabela AS ToTable, tt.SchemaNome AS ToSchema, tc.NomeColuna AS ToColumn
    FROM dbo.database_relationships r
    INNER JOIN dbo.database_tables ft ON ft.Id = r.TabelaOrigemId
    INNER JOIN dbo.database_columns fc ON fc.Id = r.ColunaOrigemId
    INNER JOIN dbo.database_tables tt ON tt.Id = r.TabelaDestinoId
    INNER JOIN dbo.database_columns tc ON tc.Id = r.ColunaDestinoId
    WHERE r.SchemaId = @schemaId
    ORDER BY ft.NomeTabela, tt.NomeTabela
  `)
  return result.recordset.map(mapRelationship)
}

async function loadTableDetails(tableId) {
  const pool = await getPool()
  const request = createRequest(pool)
  request.input('tableId', sql.Int, tableId)
  const tableResult = await request.query(`
    SELECT TOP 1 t.*,
      (SELECT COUNT(1) FROM dbo.database_columns c WHERE c.TableId = t.Id) AS ColumnCount,
      (SELECT COUNT(1) FROM dbo.database_relationships r WHERE r.TabelaOrigemId = t.Id OR r.TabelaDestinoId = t.Id) AS RelationshipCount
    FROM dbo.database_tables t
    WHERE t.Id = @tableId
  `)
  const table = tableResult.recordset[0]
  if (!table) throw new Error('Tabela nao encontrada.')

  const columnsRequest = createRequest(pool)
  columnsRequest.input('tableId', sql.Int, tableId)
  const columnsResult = await columnsRequest.query(`
    SELECT * FROM dbo.database_columns
    WHERE TableId = @tableId
    ORDER BY COALESCE(OrdinalPosition, 999999), NomeColuna
  `)

  const relationshipsRequest = createRequest(pool)
  relationshipsRequest.input('tableId', sql.Int, tableId)
  const relationshipsResult = await relationshipsRequest.query(`
    SELECT r.*,
      ft.NomeTabela AS FromTable, ft.SchemaNome AS FromSchema, fc.NomeColuna AS FromColumn,
      tt.NomeTabela AS ToTable, tt.SchemaNome AS ToSchema, tc.NomeColuna AS ToColumn
    FROM dbo.database_relationships r
    INNER JOIN dbo.database_tables ft ON ft.Id = r.TabelaOrigemId
    INNER JOIN dbo.database_columns fc ON fc.Id = r.ColunaOrigemId
    INNER JOIN dbo.database_tables tt ON tt.Id = r.TabelaDestinoId
    INNER JOIN dbo.database_columns tc ON tc.Id = r.ColunaDestinoId
    WHERE r.TabelaOrigemId = @tableId OR r.TabelaDestinoId = @tableId
    ORDER BY ft.NomeTabela, tt.NomeTabela
  `)

  const relationships = relationshipsResult.recordset.map(mapRelationship)
  return {
    table: mapTable(table),
    columns: columnsResult.recordset.map(mapColumn),
    outgoingRelationships: relationships.filter((relationship) => relationship.fromTableId === tableId),
    incomingRelationships: relationships.filter((relationship) => relationship.toTableId === tableId),
  }
}

function fakeSchema() {
  return {
    name: 'Banco Portal Educacao',
    databaseType: 'sqlserver',
    tables: [
      { name: 'Aluno', schema: 'dbo', columns: [
        { name: 'CodigoAluno', type: 'int', nullable: false, primaryKey: true },
        { name: 'Nome', type: 'varchar', length: 180, nullable: false },
        { name: 'Situacao', type: 'varchar', length: 40, nullable: true },
        { name: 'Email', type: 'varchar', length: 180, nullable: true },
      ] },
      { name: 'Matricula', schema: 'dbo', columns: [
        { name: 'CodigoMatricula', type: 'int', nullable: false, primaryKey: true },
        { name: 'CodigoAluno', type: 'int', nullable: false, foreignKey: true },
        { name: 'CodigoCurso', type: 'int', nullable: false, foreignKey: true },
        { name: 'StatusMatricula', type: 'varchar', length: 40, nullable: true },
      ] },
      { name: 'Curso', schema: 'dbo', columns: [
        { name: 'CodigoCurso', type: 'int', nullable: false, primaryKey: true },
        { name: 'NomeCurso', type: 'varchar', length: 180, nullable: false },
        { name: 'Ativo', type: 'bit', nullable: false },
      ] },
      { name: 'Professor', schema: 'dbo', columns: [
        { name: 'CodigoProfessor', type: 'int', nullable: false, primaryKey: true },
        { name: 'NomeProfessor', type: 'varchar', length: 180, nullable: false },
      ] },
      { name: 'Turma', schema: 'dbo', columns: [
        { name: 'CodigoTurma', type: 'int', nullable: false, primaryKey: true },
        { name: 'CodigoProfessor', type: 'int', nullable: false, foreignKey: true },
        { name: 'Descricao', type: 'varchar', length: 180, nullable: true },
      ] },
      { name: 'Ocorrencia', schema: 'dbo', columns: [
        { name: 'CodigoOcorrencia', type: 'int', nullable: false, primaryKey: true },
        { name: 'CodigoAluno', type: 'int', nullable: false, foreignKey: true },
        { name: 'CodigoArea', type: 'int', nullable: false, foreignKey: true },
        { name: 'StatusOcorrencia', type: 'varchar', length: 40, nullable: true },
      ] },
      { name: 'OcorrenciaArea', schema: 'dbo', columns: [
        { name: 'CodigoArea', type: 'int', nullable: false, primaryKey: true },
        { name: 'NomeArea', type: 'varchar', length: 120, nullable: false },
      ] },
      { name: 'PapelUsuario', schema: 'dbo', columns: [
        { name: 'CodigoPapel', type: 'int', nullable: false, primaryKey: true },
        { name: 'NomePapel', type: 'varchar', length: 120, nullable: false },
        { name: 'Ativo', type: 'bit', nullable: false },
      ] },
    ],
    relationships: [
      { fromTable: 'Matricula', fromColumn: 'CodigoAluno', toTable: 'Aluno', toColumn: 'CodigoAluno', constraintName: 'FK_Matricula_Aluno' },
      { fromTable: 'Matricula', fromColumn: 'CodigoCurso', toTable: 'Curso', toColumn: 'CodigoCurso', constraintName: 'FK_Matricula_Curso' },
      { fromTable: 'Turma', fromColumn: 'CodigoProfessor', toTable: 'Professor', toColumn: 'CodigoProfessor', constraintName: 'FK_Turma_Professor' },
      { fromTable: 'Ocorrencia', fromColumn: 'CodigoAluno', toTable: 'Aluno', toColumn: 'CodigoAluno', constraintName: 'FK_Ocorrencia_Aluno' },
      { fromTable: 'Ocorrencia', fromColumn: 'CodigoArea', toTable: 'OcorrenciaArea', toColumn: 'CodigoArea', constraintName: 'FK_Ocorrencia_Area' },
    ],
  }
}

async function importSchema(importData) {
  const pool = await getPool()
  if (!pool) throw new Error('Database Explorer requer banco SQL Server configurado.')

  const transaction = new sql.Transaction(pool)
  await transaction.begin()

  try {
    const schemaRequest = new sql.Request(transaction)
    schemaRequest.input('name', sql.NVarChar(250), importData.name)
    schemaRequest.input('description', sql.NVarChar(sql.MAX), importData.description)
    schemaRequest.input('projectId', sql.Int, importData.projectId)
    schemaRequest.input('databaseType', sql.NVarChar(40), importData.databaseType)
    const schemaResult = await schemaRequest.query(`
      INSERT INTO dbo.database_schemas (Nome, Descricao, ProjetoId, BancoTipo)
      OUTPUT INSERTED.Id
      VALUES (@name, @description, @projectId, @databaseType)
    `)
    const schemaId = schemaResult.recordset[0].Id

    const tableMap = new Map()
    const columnMap = new Map()
    for (const table of importData.tables) {
      const tableRequest = new sql.Request(transaction)
      tableRequest.input('schemaId', sql.Int, schemaId)
      tableRequest.input('name', sql.NVarChar(250), table.name)
      tableRequest.input('schemaName', sql.NVarChar(120), table.schemaName || null)
      tableRequest.input('description', sql.NVarChar(sql.MAX), table.description || null)
      const tableResult = await tableRequest.query(`
        INSERT INTO dbo.database_tables (SchemaId, NomeTabela, SchemaNome, Descricao)
        OUTPUT INSERTED.Id
        VALUES (@schemaId, @name, @schemaName, @description)
      `)
      const tableId = tableResult.recordset[0].Id
      tableMap.set(table.name.toLowerCase(), tableId)

      for (const column of table.columns) {
        const columnRequest = new sql.Request(transaction)
        columnRequest.input('tableId', sql.Int, tableId)
        columnRequest.input('name', sql.NVarChar(250), column.name)
        columnRequest.input('dataType', sql.NVarChar(120), column.dataType)
        columnRequest.input('length', sql.Int, column.length)
        columnRequest.input('nullable', sql.Bit, column.nullable)
        columnRequest.input('primaryKey', sql.Bit, column.primaryKey)
        columnRequest.input('foreignKey', sql.Bit, column.foreignKey)
        columnRequest.input('ordinalPosition', sql.Int, column.ordinalPosition)
        const columnResult = await columnRequest.query(`
          INSERT INTO dbo.database_columns
            (TableId, NomeColuna, TipoDado, Tamanho, PermiteNulo, IsPrimaryKey, IsForeignKey, OrdinalPosition)
          OUTPUT INSERTED.Id
          VALUES (@tableId, @name, @dataType, @length, @nullable, @primaryKey, @foreignKey, @ordinalPosition)
        `)
        columnMap.set(`${table.name.toLowerCase()}::${column.name.toLowerCase()}`, columnResult.recordset[0].Id)
      }
    }

    let relationshipCount = 0
    const relationshipKeys = new Set()
    for (const relationship of importData.relationships) {
      const key = `${relationship.fromTable.toLowerCase()}::${relationship.fromColumn.toLowerCase()}::${relationship.toTable.toLowerCase()}::${relationship.toColumn.toLowerCase()}`
      if (relationshipKeys.has(key)) continue
      relationshipKeys.add(key)
      const fromTableId = tableMap.get(relationship.fromTable.toLowerCase())
      const toTableId = tableMap.get(relationship.toTable.toLowerCase())
      const fromColumnId = columnMap.get(`${relationship.fromTable.toLowerCase()}::${relationship.fromColumn.toLowerCase()}`)
      const toColumnId = columnMap.get(`${relationship.toTable.toLowerCase()}::${relationship.toColumn.toLowerCase()}`)
      if (!fromTableId || !toTableId || !fromColumnId || !toColumnId) continue

      const relationshipRequest = new sql.Request(transaction)
      relationshipRequest.input('schemaId', sql.Int, schemaId)
      relationshipRequest.input('fromTableId', sql.Int, fromTableId)
      relationshipRequest.input('fromColumnId', sql.Int, fromColumnId)
      relationshipRequest.input('toTableId', sql.Int, toTableId)
      relationshipRequest.input('toColumnId', sql.Int, toColumnId)
      relationshipRequest.input('constraintName', sql.NVarChar(250), relationship.constraintName || null)
      relationshipRequest.input('relationType', sql.NVarChar(80), relationship.relationType || 'foreign_key')
      await relationshipRequest.query(`
        INSERT INTO dbo.database_relationships
          (SchemaId, TabelaOrigemId, ColunaOrigemId, TabelaDestinoId, ColunaDestinoId, NomeConstraint, TipoRelacao)
        VALUES (@schemaId, @fromTableId, @fromColumnId, @toTableId, @toColumnId, @constraintName, @relationType)
      `)
      relationshipCount += 1
    }

    const importRequest = new sql.Request(transaction)
    importRequest.input('schemaId', sql.Int, schemaId)
    importRequest.input('fileName', sql.NVarChar(260), importData.fileName)
    importRequest.input('fileType', sql.NVarChar(40), 'json')
    importRequest.input('status', sql.NVarChar(40), 'completed')
    await importRequest.query(`
      INSERT INTO dbo.database_imports (SchemaId, NomeArquivo, TipoArquivo, Status)
      VALUES (@schemaId, @fileName, @fileType, @status)
    `)

    await transaction.commit()
    return {
      schema: await getSchemaSummary(schemaId),
      summary: {
        tables: importData.tables.length,
        columns: importData.tables.reduce((total, table) => total + table.columns.length, 0),
        relationships: relationshipCount,
      },
    }
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

router.get('/example', (_req, res) => {
  return res.json(fakeSchema())
})

router.get('/schemas', async (_req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Database Explorer requer banco SQL Server configurado.')

    const result = await createRequest(pool).query(`
      SELECT s.*,
        (SELECT COUNT(1) FROM dbo.database_tables t WHERE t.SchemaId = s.Id) AS TotalTables,
        (SELECT COUNT(1) FROM dbo.database_columns c INNER JOIN dbo.database_tables t ON t.Id = c.TableId WHERE t.SchemaId = s.Id) AS TotalColumns,
        (SELECT COUNT(1) FROM dbo.database_relationships r WHERE r.SchemaId = s.Id) AS TotalRelationships
      FROM dbo.database_schemas s
      ORDER BY s.AtualizadoEm DESC
    `)
    return res.json(result.recordset.map(mapSchema))
  } catch (error) {
    return res.status(500).json({ message: error instanceof Error ? error.message : 'Nao foi possivel listar schemas.' })
  }
})

router.post('/schemas', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Database Explorer requer banco SQL Server configurado.')

    const name = normalizeString(req.body?.name, 250)
    if (!name) throw new Error('Nome do schema e obrigatorio.')

    const request = createRequest(pool)
    request.input('name', sql.NVarChar(250), name)
    request.input('description', sql.NVarChar(sql.MAX), normalizeString(req.body?.description))
    request.input('projectId', sql.Int, toNullableInt(req.body?.projectId))
    request.input('databaseType', sql.NVarChar(40), normalizeDatabaseType(req.body?.databaseType))
    const result = await request.query(`
      INSERT INTO dbo.database_schemas (Nome, Descricao, ProjetoId, BancoTipo)
      OUTPUT INSERTED.Id
      VALUES (@name, @description, @projectId, @databaseType)
    `)
    return res.status(201).json(await getSchemaSummary(result.recordset[0].Id))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel criar o schema.' })
  }
})

router.post('/schemas/import', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const importData = parseImportPayload(req.body)
    return res.status(201).json(await importSchema(importData))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel importar o schema.' })
  }
})

router.get('/schemas/:id', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const schemaId = toNullableInt(req.params.id)
    if (!schemaId) throw new Error('Schema invalido.')
    return res.json({
      schema: await getSchemaSummary(schemaId),
      tables: await listSchemaTables(schemaId),
      relationships: await listSchemaRelationships(schemaId),
    })
  } catch (error) {
    return res.status(404).json({ message: error instanceof Error ? error.message : 'Schema nao encontrado.' })
  }
})

router.delete('/schemas/:id', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Database Explorer requer banco SQL Server configurado.')
    const schemaId = toNullableInt(req.params.id)
    if (!schemaId) throw new Error('Schema invalido.')

    const request = createRequest(pool)
    request.input('id', sql.Int, schemaId)
    await request.query(`
      DELETE FROM dbo.database_relationships WHERE SchemaId = @id;
      DELETE FROM dbo.database_imports WHERE SchemaId = @id;
      DELETE c
      FROM dbo.database_columns c
      INNER JOIN dbo.database_tables t ON t.Id = c.TableId
      WHERE t.SchemaId = @id;
      DELETE FROM dbo.database_tables WHERE SchemaId = @id;
      DELETE FROM dbo.database_schemas WHERE Id = @id;
    `)
    return res.json({ deleted: true, id: schemaId })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel remover o schema.' })
  }
})

router.get('/schemas/:id/search', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const pool = await getPool()
    if (!pool) throw new Error('Database Explorer requer banco SQL Server configurado.')
    const schemaId = toNullableInt(req.params.id)
    const search = normalizeString(req.query.q, 250)
    if (!schemaId) throw new Error('Schema invalido.')

    const request = createRequest(pool)
    request.input('schemaId', sql.Int, schemaId)
    request.input('search', sql.NVarChar(250), search)
    const tables = await request.query(`
      SELECT t.*,
        (SELECT COUNT(1) FROM dbo.database_columns c WHERE c.TableId = t.Id) AS ColumnCount,
        (SELECT COUNT(1) FROM dbo.database_relationships r WHERE r.TabelaOrigemId = t.Id OR r.TabelaDestinoId = t.Id) AS RelationshipCount
      FROM dbo.database_tables t
      WHERE t.SchemaId = @schemaId
        AND (@search = '' OR t.NomeTabela LIKE '%' + @search + '%' OR t.SchemaNome LIKE '%' + @search + '%')
      ORDER BY t.NomeTabela
    `)

    const columnRequest = createRequest(pool)
    columnRequest.input('schemaId', sql.Int, schemaId)
    columnRequest.input('search', sql.NVarChar(250), search)
    const columns = await columnRequest.query(`
      SELECT c.*, t.NomeTabela AS TableName, t.SchemaNome AS TableSchema
      FROM dbo.database_columns c
      INNER JOIN dbo.database_tables t ON t.Id = c.TableId
      WHERE t.SchemaId = @schemaId
        AND (
          @search = ''
          OR c.NomeColuna LIKE '%' + @search + '%'
          OR c.TipoDado LIKE '%' + @search + '%'
          OR t.NomeTabela LIKE '%' + @search + '%'
        )
      ORDER BY t.NomeTabela, COALESCE(c.OrdinalPosition, 999999), c.NomeColuna
    `)

    return res.json({
      tables: tables.recordset.map(mapTable),
      columns: columns.recordset.map((row) => ({
        ...mapColumn(row),
        tableName: row.TableName,
        tableSchema: row.TableSchema || '',
      })),
    })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel pesquisar no schema.' })
  }
})

router.get('/tables/:tableId', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const tableId = toNullableInt(req.params.tableId)
    if (!tableId) throw new Error('Tabela invalida.')
    return res.json(await loadTableDetails(tableId))
  } catch (error) {
    return res.status(404).json({ message: error instanceof Error ? error.message : 'Tabela nao encontrada.' })
  }
})

router.get('/schemas/:id/relationships', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const schemaId = toNullableInt(req.params.id)
    if (!schemaId) throw new Error('Schema invalido.')
    return res.json(await listSchemaRelationships(schemaId))
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel listar relacionamentos.' })
  }
})

router.post('/query-builder/select', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const schemaId = toNullableInt(req.body?.schemaId)
    const tableId = toNullableInt(req.body?.tableId)
    if (!schemaId || !tableId) throw new Error('Schema e tabela sao obrigatorios.')

    const details = await loadTableDetails(tableId)
    if (details.table.schemaId !== schemaId) throw new Error('Tabela nao pertence ao schema informado.')

    const databaseType = (await getSchemaSummary(schemaId)).databaseType
    const requestedColumns = Array.isArray(req.body?.columns) ? req.body.columns.map((column) => normalizeString(column, 250)).filter(Boolean) : []
    const columnMap = new Map(details.columns.map((column) => [column.name.toLowerCase(), column]))
    const selectColumns = requestedColumns.length
      ? requestedColumns.map((name) => {
          const column = columnMap.get(name.toLowerCase())
          if (!column) throw new Error(`Coluna ${name} nao existe na tabela selecionada.`)
          return quoteIdentifier(column.name)
        }).join(', ')
      : '*'

    const filters = Array.isArray(req.body?.filters) ? req.body.filters : []
    const where = filters.map((filter) => {
      const columnName = normalizeString(filter?.column, 250)
      const column = columnMap.get(columnName.toLowerCase())
      if (!column) throw new Error(`Coluna de filtro ${columnName} nao existe na tabela selecionada.`)
      const operator = normalizeString(filter?.operator, 12).toUpperCase()
      if (!ALLOWED_FILTER_OPERATORS.includes(operator)) throw new Error(`Operador ${operator} nao permitido para filtros.`)
      return `${quoteIdentifier(column.name)} ${operator} ${sqlValue(filter?.value)}`
    })

    const top = toNullableInt(req.body?.top)
    const sqlParts = []
    if (databaseType === 'sqlserver') {
      sqlParts.push(`SELECT${top ? ` TOP ${Math.min(top, 1000)}` : ''} ${selectColumns}`)
      sqlParts.push(`FROM ${qualifiedTableName(details.table)}`)
      if (where.length) sqlParts.push(`WHERE ${where.join(' AND ')}`)
      return res.json({ sql: `${sqlParts.join(' ')};` })
    } else {
      sqlParts.push(`SELECT ${selectColumns}`)
      sqlParts.push(`FROM ${qualifiedTableName(details.table)}`)
      if (where.length) sqlParts.push(`WHERE ${where.join(' AND ')}`)
      sqlParts.push(`${top ? `LIMIT ${Math.min(top, 1000)}` : ''};`)
    }

    return res.json({ sql: sqlParts.filter(Boolean).join(' ') })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel gerar o SELECT.' })
  }
})

router.post('/schemas/:id/ask', async (req, res) => {
  try {
    await ensureDatabaseExplorerSchema()
    const schemaId = toNullableInt(req.params.id)
    if (!schemaId) throw new Error('Schema invalido.')

    const question = normalizeString(req.body?.question, 500)
    if (!question) throw new Error('Informe uma pergunta para analise por regras.')

    const [schema, tables, relationships] = await Promise.all([
      getSchemaSummary(schemaId),
      listSchemaTables(schemaId),
      listSchemaRelationships(schemaId),
    ])

    const normalizedQuestion = normalizeSearchText(question)
    const relevantTerms = unique(normalizedQuestion.split(/[^a-z0-9_]+/i).filter((term) => term.length > 2))
    const expandedTerms = unique([
      ...relevantTerms,
      ...(relevantTerms.some((term) => ['status', 'situacao', 'situacoes'].includes(term)) ? ['status', 'situacao', 'ativo', 'inativo'] : []),
      ...(relevantTerms.some((term) => ['aluno', 'alunos'].includes(term)) ? ['aluno', 'codigoaluno'] : []),
      ...(relevantTerms.some((term) => ['matricula', 'matriculas'].includes(term)) ? ['matricula', 'codigomatricula'] : []),
    ])

    const tableDetails = await Promise.all(tables.map((table) => loadTableDetails(table.id)))
    const matches = []
    tableDetails.forEach((details) => {
      const tableName = normalizeSearchText(details.table.name)
      details.columns.forEach((column) => {
        const columnName = normalizeSearchText(column.name)
        const typeName = normalizeSearchText(column.dataType)
        const score = expandedTerms.filter((term) => tableName.includes(term) || columnName.includes(term) || typeName.includes(term)).length
        if (score > 0) {
          matches.push({
            table: details.table.name,
            tableId: details.table.id,
            column: column.name,
            reason: columnName.includes('status') || columnName.includes('situacao')
              ? 'Coluna contem termo relacionado a status ou situacao.'
              : 'Tabela, coluna ou tipo contem termo da pergunta.',
            score,
          })
        }
      })
    })

    matches.sort((a, b) => b.score - a.score || a.table.localeCompare(b.table))

    const relationshipIntent = /\b(relacionamento|relaciona|ligacao|liga|fk|foreign)\b/.test(normalizedQuestion)
    const selectIntent = /\b(listar|consulta|select|gerar)\b/.test(normalizedQuestion)
    let relationshipMatches = []
    if (relationshipIntent) {
      relationshipMatches = relationships.filter((relationship) => {
        const from = normalizeSearchText(relationship.fromTable)
        const to = normalizeSearchText(relationship.toTable)
        return expandedTerms.some((term) => from.includes(term)) && expandedTerms.some((term) => to.includes(term))
      })
    }

    const likelyTable = tables.find((table) => expandedTerms.some((term) => normalizeSearchText(table.name).includes(term))) || tables[0]
    const suggestedSql = likelyTable
      ? `SELECT${schema.databaseType === 'sqlserver' ? ' TOP 100' : ''} * FROM ${qualifiedTableName({ name: likelyTable.name, schemaName: likelyTable.schemaName })}${schema.databaseType === 'sqlserver' ? '' : ' LIMIT 100'};`
      : ''

    let answer = 'Analise por regras concluida com base no schema importado.'
    if (relationshipMatches.length) {
      answer = 'Encontrei relacionamentos diretos entre tabelas mencionadas.'
    } else if (matches.length) {
      answer = 'Encontrei possiveis tabelas e colunas relacionadas aos termos pesquisados.'
    } else if (selectIntent && likelyTable) {
      answer = 'Sugeri um SELECT basico para a tabela mais provavel.'
    }

    return res.json({
      type: 'rule_based_answer',
      confidence: matches.length >= 3 || relationshipMatches.length ? 'medium' : 'low',
      answer,
      matches: matches.slice(0, 12),
      relationships: relationshipMatches,
      suggestedSql: selectIntent || matches.length ? suggestedSql : '',
    })
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : 'Nao foi possivel analisar a pergunta.' })
  }
})

export default router

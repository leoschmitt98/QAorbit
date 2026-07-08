import { useQuery } from '@tanstack/react-query'

export interface DatabaseExplorerSchema {
  id: number
  name: string
  description: string
  projectId: string
  databaseType: string
  totalTables: number
  totalColumns: number
  totalRelationships: number
  createdAt: string | null
  updatedAt: string | null
}

export interface DatabaseExplorerTable {
  id: number
  schemaId: number
  name: string
  schemaName: string
  description: string
  columnCount: number
  relationshipCount: number
}

export interface DatabaseExplorerColumn {
  id: number
  tableId: number
  name: string
  dataType: string
  length: number | null
  nullable: boolean
  primaryKey: boolean
  foreignKey: boolean
  ordinalPosition: number | null
  tableName?: string
  tableSchema?: string
}

export interface DatabaseExplorerRelationship {
  id: number
  schemaId: number
  fromTableId: number
  fromColumnId: number
  toTableId: number
  toColumnId: number
  fromTable: string
  fromSchema: string
  fromColumn: string
  toTable: string
  toSchema: string
  toColumn: string
  constraintName: string
  relationType: string
}

export interface SchemaDetails {
  schema: DatabaseExplorerSchema
  tables: DatabaseExplorerTable[]
  relationships: DatabaseExplorerRelationship[]
}

export interface TableDetails {
  table: DatabaseExplorerTable
  columns: DatabaseExplorerColumn[]
  outgoingRelationships: DatabaseExplorerRelationship[]
  incomingRelationships: DatabaseExplorerRelationship[]
}

export interface SchemaSearchResult {
  tables: DatabaseExplorerTable[]
  columns: DatabaseExplorerColumn[]
}

export interface ImportSummary {
  schema: DatabaseExplorerSchema
  summary: {
    tables: number
    columns: number
    relationships: number
  }
}

export interface SelectBuilderPayload {
  schemaId: number
  tableId: number
  columns: string[]
  filters: Array<{ column: string; operator: string; value: string }>
  top?: number
}

export interface RuleBasedAnswer {
  type: 'rule_based_answer'
  confidence: 'low' | 'medium' | 'high'
  answer: string
  matches: Array<{ table: string; tableId: number; column: string; reason: string; score?: number }>
  relationships: DatabaseExplorerRelationship[]
  suggestedSql: string
}

async function parseJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.message || `Falha ao processar ${response.url}`)
  }
  return body as T
}

export async function listDatabaseExplorerSchemas() {
  const response = await fetch('/api/database-explorer/schemas')
  return parseJson<DatabaseExplorerSchema[]>(response)
}

export async function getDatabaseExplorerSchema(schemaId: string | number) {
  const response = await fetch(`/api/database-explorer/schemas/${encodeURIComponent(String(schemaId))}`)
  return parseJson<SchemaDetails>(response)
}

export async function importDatabaseExplorerSchema(payload: unknown) {
  const response = await fetch('/api/database-explorer/schemas/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<ImportSummary>(response)
}

export async function deleteDatabaseExplorerSchema(schemaId: string | number) {
  const response = await fetch(`/api/database-explorer/schemas/${encodeURIComponent(String(schemaId))}`, {
    method: 'DELETE',
  })
  return parseJson<{ deleted: boolean; id: number }>(response)
}

export async function getDatabaseExplorerExample() {
  const response = await fetch('/api/database-explorer/example')
  return parseJson<Record<string, unknown>>(response)
}

export async function searchDatabaseExplorerSchema(schemaId: string | number, query: string) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  const response = await fetch(`/api/database-explorer/schemas/${encodeURIComponent(String(schemaId))}/search?${params.toString()}`)
  return parseJson<SchemaSearchResult>(response)
}

export async function getDatabaseExplorerTable(tableId: string | number) {
  const response = await fetch(`/api/database-explorer/tables/${encodeURIComponent(String(tableId))}`)
  return parseJson<TableDetails>(response)
}

export async function buildDatabaseExplorerSelect(payload: SelectBuilderPayload) {
  const response = await fetch('/api/database-explorer/query-builder/select', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<{ sql: string }>(response)
}

export async function askDatabaseExplorer(schemaId: string | number, question: string) {
  const response = await fetch(`/api/database-explorer/schemas/${encodeURIComponent(String(schemaId))}/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  return parseJson<RuleBasedAnswer>(response)
}

export function useDatabaseExplorerSchemasQuery() {
  return useQuery({
    queryKey: ['database-explorer-schemas'],
    queryFn: listDatabaseExplorerSchemas,
  })
}

export function useDatabaseExplorerSchemaQuery(schemaId?: string) {
  return useQuery({
    queryKey: ['database-explorer-schema', schemaId],
    queryFn: () => getDatabaseExplorerSchema(schemaId || ''),
    enabled: Boolean(schemaId),
  })
}

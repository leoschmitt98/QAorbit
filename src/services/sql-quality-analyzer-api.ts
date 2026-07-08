import { useQuery } from '@tanstack/react-query'

export type SqlQualityEnvironment = 'Master' | 'Hotfix' | 'HML' | 'Producao'
export type SqlQualitySource = 'Profiler' | 'Extended Events' | 'Manual'
export type SqlRiskLevel = 'low' | 'attention' | 'critical'
export type SqlFindingSeverity = 'warning' | 'critical'
export type SqlComparisonStatus = 'improved' | 'worsened' | 'equal'

export interface SqlQualityFinding {
  id?: string
  queryId?: string
  findingType: string
  severity: SqlFindingSeverity
  fieldName: string
  expectedType: string
  detectedValue: string
  message: string
  suggestion: string
}

export interface SqlQualityQuery {
  id?: string
  analysisId?: string
  order?: number
  rawSql: string
  normalizedSql: string
  queryType: string
  mainObjectName: string
  durationMs: number
  cpuMs: number
  reads: number
  writes: number
  riskLevel: SqlRiskLevel
  findings: SqlQualityFinding[]
}

export interface SqlQualityAnalysisSummary {
  id: string
  projectId: string
  projectName: string
  schemaId: string
  schemaName: string
  name: string
  environment: SqlQualityEnvironment
  source: SqlQualitySource
  ownerName: string
  createdAt: string | null
  updatedAt: string | null
  totalQueries: number
  criticalQueries: number
  totalFindings: number
}

export interface SqlQualityAnalysis extends SqlQualityAnalysisSummary {
  rawSql: string
  rawMetrics: string
  queries: SqlQualityQuery[]
}

export interface SqlQualityPayload {
  name: string
  projectId: string
  schemaId: string
  environment: SqlQualityEnvironment
  source: SqlQualitySource
  rawSql: string
  rawMetrics: string
}

export interface SqlQualityComparison {
  masterQueryId: string
  hotfixQueryId: string
  normalizedSql: string
  mainObjectName: string
  masterDurationMs: number
  hotfixDurationMs: number
  masterReads: number
  hotfixReads: number
  masterCpuMs: number
  hotfixCpuMs: number
  durationDiffPercent: number
  readsDiffPercent: number
  cpuDiffPercent: number
  status: SqlComparisonStatus
}

export interface SqlQualityComparisonResult {
  masterAnalysis: SqlQualityAnalysis
  hotfixAnalysis: SqlQualityAnalysis
  comparisons: SqlQualityComparison[]
  summary: {
    total: number
    improved: number
    worsened: number
    equal: number
  }
}

export type SqlCaptureStatus = 'recording' | 'finalized' | 'imported'

export interface SqlCaptureSession {
  id: string
  captureId: string
  projectId: string
  projectName: string
  name: string
  environment: SqlQualityEnvironment
  databaseName: string
  minimumDurationMs: number
  status: SqlCaptureStatus
  startedAt: string | null
  finishedAt: string | null
  rawSql: string
  rawMetrics: string
  analysisId: string
  ownerName: string
  createdAt: string | null
  updatedAt: string | null
}

export interface SqlCaptureScripts {
  sessionName: string
  databaseName: string
  minimumDurationMs: number
  startScript: string
  stopAndReadScript: string
}

async function parseJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.message || `Falha ao processar ${response.url}`)
  return body as T
}

export async function generateSqlCaptureScripts(payload: {
  sessionName: string
  databaseName: string
  minimumDurationMs: number
}) {
  const response = await fetch('/api/sql-quality-analyzer/capture-scripts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<SqlCaptureScripts>(response)
}

export async function listSqlCaptureSessions() {
  const response = await fetch('/api/sql-quality-analyzer/capture-sessions')
  return parseJson<SqlCaptureSession[]>(response)
}

export async function startSqlCaptureSession(payload: {
  projectId: string
  name: string
  environment: SqlQualityEnvironment
  databaseName: string
  minimumDurationMs: number
}) {
  const response = await fetch('/api/sql-quality-analyzer/capture-sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<SqlCaptureSession>(response)
}

export async function finalizeSqlCaptureSession(captureId: string) {
  const response = await fetch(`/api/sql-quality-analyzer/capture-sessions/${encodeURIComponent(captureId)}/finalize`, {
    method: 'POST',
  })
  return parseJson<SqlCaptureSession>(response)
}

export async function importSqlCaptureSession(captureId: string, payload: {
  projectId: string
  schemaId: string
  analysisName: string
  rawSql: string
  rawMetrics: string
}) {
  const response = await fetch(`/api/sql-quality-analyzer/capture-sessions/${encodeURIComponent(captureId)}/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<{ session: SqlCaptureSession; analysis: SqlQualityAnalysis }>(response)
}

export async function listSqlQualityAnalyses() {
  const response = await fetch('/api/sql-quality-analyzer')
  return parseJson<SqlQualityAnalysisSummary[]>(response)
}

export async function getSqlQualityAnalysis(id: string) {
  const response = await fetch(`/api/sql-quality-analyzer/${encodeURIComponent(id)}`)
  return parseJson<SqlQualityAnalysis>(response)
}

export async function previewSqlQualityAnalysis(payload: Pick<SqlQualityPayload, 'projectId' | 'schemaId' | 'rawSql' | 'rawMetrics'>) {
  const response = await fetch('/api/sql-quality-analyzer/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<{ schemaId: string; queries: SqlQualityQuery[] }>(response)
}

export async function createSqlQualityAnalysis(payload: SqlQualityPayload) {
  const response = await fetch('/api/sql-quality-analyzer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<SqlQualityAnalysis>(response)
}

export async function compareSqlQualityAnalyses(masterAnalysisId: string, hotfixAnalysisId: string) {
  const response = await fetch('/api/sql-quality-analyzer/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ masterAnalysisId, hotfixAnalysisId }),
  })
  return parseJson<SqlQualityComparisonResult>(response)
}

export async function deleteSqlQualityAnalysis(id: string) {
  const response = await fetch(`/api/sql-quality-analyzer/${encodeURIComponent(id)}`, { method: 'DELETE' })
  return parseJson<{ deleted: boolean; id: string }>(response)
}

export function useSqlQualityAnalysesQuery() {
  return useQuery({
    queryKey: ['sql-quality-analyses'],
    queryFn: listSqlQualityAnalyses,
  })
}

export function useSqlCaptureSessionsQuery() {
  return useQuery({
    queryKey: ['sql-quality-capture-sessions'],
    queryFn: listSqlCaptureSessions,
  })
}

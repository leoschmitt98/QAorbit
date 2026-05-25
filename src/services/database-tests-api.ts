import { useQuery } from '@tanstack/react-query'

export const DATABASE_TEST_STATUSES = ['Pendente', 'Aprovado', 'Reprovado', 'Precisa analise'] as const
export type DatabaseTestStatus = (typeof DATABASE_TEST_STATUSES)[number]

export interface DatabaseTest {
  id: string
  projectId: string
  projectName: string
  moduleId: string
  moduleName: string
  name: string
  scenario: string
  objective: string
  environment: string
  sqlQuery: string
  expectedResult: string
  actualResult: string
  status: DatabaseTestStatus
  notes: string
  ownerName: string
  createdAt: string | null
  updatedAt: string | null
}

export interface DatabaseTestPayload {
  projectId: string
  moduleId: string
  name: string
  scenario: string
  objective: string
  environment: string
  sqlQuery: string
  expectedResult: string
  actualResult: string
  status: DatabaseTestStatus
  notes: string
}

export interface DatabaseTestFilters {
  projectId?: string
  moduleId?: string
  status?: string
  search?: string
}

export const READ_ONLY_SQL_MESSAGE = 'Por segurança, o QA Orbit permite inicialmente apenas consultas de leitura. Utilize comandos SELECT para validar os dados.'
const BLOCKED_SQL_COMMANDS = ['UPDATE', 'DELETE', 'DROP', 'TRUNCATE', 'ALTER', 'INSERT', 'EXEC', 'MERGE', 'CREATE']

export function validateReadOnlySql(sqlQuery: string) {
  const text = sqlQuery
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .trim()

  if (!text) return ''
  if (!/^(select|with)\b/i.test(text)) return READ_ONLY_SQL_MESSAGE

  const semicolonMatches = text.match(/;/g) || []
  if (semicolonMatches.length > 1 || (semicolonMatches.length === 1 && !/;\s*$/.test(text))) {
    return 'Por segurança, envie apenas uma consulta por vez no QA Orbit.'
  }

  const commandPattern = new RegExp(`\\b(${BLOCKED_SQL_COMMANDS.join('|')})\\b`, 'i')
  if (commandPattern.test(text)) return READ_ONLY_SQL_MESSAGE
  return ''
}

async function parseJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(body?.message || `Falha ao processar ${response.url}`)
  }
  return body as T
}

function queryString(filters: DatabaseTestFilters) {
  const params = new URLSearchParams()
  if (filters.projectId) params.set('projectId', filters.projectId)
  if (filters.moduleId) params.set('moduleId', filters.moduleId)
  if (filters.status) params.set('status', filters.status)
  if (filters.search) params.set('search', filters.search)
  const text = params.toString()
  return text ? `?${text}` : ''
}

export async function listDatabaseTests(filters: DatabaseTestFilters = {}) {
  const response = await fetch(`/api/database-tests${queryString(filters)}`)
  return parseJson<DatabaseTest[]>(response)
}

export async function getDatabaseTest(testId: string) {
  const response = await fetch(`/api/database-tests/${encodeURIComponent(testId)}`)
  return parseJson<DatabaseTest>(response)
}

export async function createDatabaseTest(payload: DatabaseTestPayload) {
  const response = await fetch('/api/database-tests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<DatabaseTest>(response)
}

export async function updateDatabaseTest(testId: string, payload: DatabaseTestPayload) {
  const response = await fetch(`/api/database-tests/${encodeURIComponent(testId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseJson<DatabaseTest>(response)
}

export async function deleteDatabaseTest(testId: string) {
  const response = await fetch(`/api/database-tests/${encodeURIComponent(testId)}`, {
    method: 'DELETE',
  })
  return parseJson<{ deleted: boolean; id: string }>(response)
}

export function useDatabaseTestsQuery(filters: DatabaseTestFilters = {}) {
  return useQuery({
    queryKey: ['database-tests', filters],
    queryFn: () => listDatabaseTests(filters),
  })
}

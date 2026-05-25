import type { SecuritySmokePayload, SecuritySmokeResult } from '@/types/technical-smoke'

async function parseJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(body?.message || `Falha ao processar ${response.url}`)
  }

  return body as T
}

export async function runSecuritySmoke(payload: SecuritySmokePayload) {
  const response = await fetch('/api/security-smoke/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  return parseJson<SecuritySmokeResult>(response)
}

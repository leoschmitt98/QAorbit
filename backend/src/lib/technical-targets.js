function normalizeHost(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
}

export function parseAllowedTargetHosts() {
  const raw = String(process.env.QA_ORBIT_ALLOWED_TEST_HOSTS || '').trim()
  if (!raw) return []

  return raw
    .split(',')
    .map((entry) => normalizeHost(entry))
    .filter(Boolean)
}

export function assertAllowedTargetUrl(urlValue) {
  const raw = String(urlValue || '').trim()
  if (!raw) {
    const error = new Error('Informe uma URL valida para executar o ensaio tecnico.')
    error.statusCode = 400
    throw error
  }

  let parsed

  try {
    parsed = new URL(raw)
  } catch {
    const error = new Error('A URL informada nao e valida.')
    error.statusCode = 400
    throw error
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const error = new Error('Somente URLs HTTP ou HTTPS sao aceitas.')
    error.statusCode = 400
    throw error
  }

  const allowedHosts = parseAllowedTargetHosts()
  if (allowedHosts.length > 0) {
    const hostname = normalizeHost(parsed.hostname)
    const isAllowed = allowedHosts.some((allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`))

    if (!isAllowed) {
      const error = new Error(
        `Host fora da whitelist de testes tecnicos. Ajuste QA_ORBIT_ALLOWED_TEST_HOSTS para liberar ${parsed.hostname}.`,
      )
      error.statusCode = 403
      throw error
    }
  }

  return parsed
}

export function maskSensitiveText(value) {
  return String(value || '')
    .replace(/([?&](?:token|access_token|auth|authorization|password|senha|key|apikey)=)[^&\s]+/gi, '$1[masked]')
    .replace(/((?:password|senha|token|authorization|cookie|apikey|api[-_ ]?key)\s*[:=]\s*)(.+)/gi, '$1[masked]')
    .replace(/Bearer\s+[A-Za-z0-9\-_.=+/]+/gi, 'Bearer [masked]')
}

export function sanitizeUrlForLogs(urlValue) {
  try {
    const parsed = new URL(String(urlValue || '').trim())
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return maskSensitiveText(urlValue)
  }
}

export function parseHeadersInput(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, headerValue]) => [String(key).trim(), String(headerValue ?? '').trim()])
        .filter(([key, headerValue]) => key && headerValue),
    )
  }

  const result = {}
  const lines = String(value || '').split(/\r?\n/)

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    const separatorIndex = trimmed.indexOf(':')
    if (separatorIndex <= 0) continue

    const key = trimmed.slice(0, separatorIndex).trim()
    const headerValue = trimmed.slice(separatorIndex + 1).trim()

    if (key && headerValue) {
      result[key] = headerValue
    }
  }

  return result
}

import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Router } from 'express'
import {
  assertAllowedTargetUrl,
  maskSensitiveText,
  parseHeadersInput,
  sanitizeUrlForLogs,
} from '../lib/technical-targets.js'

const router = Router()

function limitText(value, max = 12000) {
  const text = String(value || '')
  return text.length > max ? `${text.slice(0, max)}\n...[truncado]` : text
}

function sanitizeFileSegment(value, fallback) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || fallback
}

function parseDurationSeconds(value) {
  const duration = Number(value)
  if (!Number.isFinite(duration) || duration <= 0) return 20
  return Math.max(5, Math.min(Math.round(duration), 300))
}

function parseVirtualUsers(value) {
  const vus = Number(value)
  if (!Number.isFinite(vus) || vus <= 0) return 5
  return Math.max(1, Math.min(Math.round(vus), 100))
}

function parseRampUpSeconds(value, durationSeconds) {
  const rampUp = Number(value)
  if (!Number.isFinite(rampUp) || rampUp < 0) return 0
  return Math.max(0, Math.min(Math.round(rampUp), Math.max(durationSeconds - 1, 0)))
}

function buildK6Script({
  targetUrl,
  method,
  headers,
  payload,
  vus,
  durationSeconds,
  rampUpSeconds,
}) {
  const stages =
    rampUpSeconds > 0
      ? [
          { duration: `${rampUpSeconds}s`, target: vus },
          { duration: `${Math.max(durationSeconds - rampUpSeconds, 1)}s`, target: vus },
        ]
      : null

  return `
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = ${JSON.stringify(
    stages
      ? {
          stages,
          thresholds: {
            http_req_failed: ['rate<0.1'],
            http_req_duration: ['p(95)<2000'],
          },
        }
      : {
          vus,
          duration: `${durationSeconds}s`,
          thresholds: {
            http_req_failed: ['rate<0.1'],
            http_req_duration: ['p(95)<2000'],
          },
        },
    null,
    2,
  )};

export default function () {
  const response = http.request(${JSON.stringify(method)}, ${JSON.stringify(targetUrl)}, ${
    payload ? JSON.stringify(payload) : 'null'
  }, {
    headers: ${JSON.stringify(headers, null, 2)},
  });

  check(response, {
    'status abaixo de 500': (res) => res.status < 500,
  });

  sleep(1);
}
`.trim()
}

function getMetricValue(metric, field) {
  if (!metric || typeof metric !== 'object') return null
  const value = metric.values?.[field]
  return typeof value === 'number' ? value : null
}

function parseNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return null

  const normalized = value.replace(',', '.').trim()
  const match = normalized.match(/-?\d+(?:\.\d+)?/)
  if (!match) return null

  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? parsed : null
}

function metricFromSummary(summary, name, fieldCandidates) {
  const metric = summary?.metrics?.[name]
  if (!metric || typeof metric !== 'object') return null

  for (const field of fieldCandidates) {
    const value = metric.values?.[field]
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }
  }

  return null
}

function extractSummaryFromJson(summary) {
  return {
    requests: metricFromSummary(summary, 'http_reqs', ['count']) ?? metricFromSummary(summary, 'iterations', ['count']),
    errorRate: metricFromSummary(summary, 'http_req_failed', ['rate', 'passes', 'fails']),
    requestDuration: {
      averageMs: metricFromSummary(summary, 'http_req_duration', ['avg', 'average']),
      p95Ms: metricFromSummary(summary, 'http_req_duration', ['p(95)', 'p95']),
      p99Ms: metricFromSummary(summary, 'http_req_duration', ['p(99)', 'p99']),
    },
    httpReqsPerSecond: metricFromSummary(summary, 'http_reqs', ['rate', 'rate/s']),
    vusMax: metricFromSummary(summary, 'vus_max', ['value', 'max']) ?? metricFromSummary(summary, 'vus', ['max', 'value']),
  }
}

function extractSummaryFromLogs(logs) {
  const text = String(logs || '')
  const lineOf = (metricName) =>
    text
      .split(/\r?\n/)
      .find((line) => line.toLowerCase().includes(metricName.toLowerCase())) || ''

  const requestsLine = lineOf('http_reqs')
  const failedLine = lineOf('http_req_failed')
  const durationLine = lineOf('http_req_duration')
  const vusLine = lineOf('vus_max')

  const requestsCountMatch = requestsLine.match(/:\s*([0-9]+(?:[.,][0-9]+)?)(?:\s|$)/)
  const requestsRateMatch = requestsLine.match(/([0-9]+(?:[.,][0-9]+)?)\/s/)
  const failedPercentMatch = failedLine.match(/([0-9]+(?:[.,][0-9]+)?)%/)
  const avgMatch = durationLine.match(/avg=([0-9]+(?:[.,][0-9]+)?)/i)
  const p95Match = durationLine.match(/p\(95\)=([0-9]+(?:[.,][0-9]+)?)/i)
  const p99Match = durationLine.match(/p\(99\)=([0-9]+(?:[.,][0-9]+)?)/i)
  const vusValueMatch = vusLine.match(/:\s*([0-9]+(?:[.,][0-9]+)?)/)

  const errorPercent = parseNumber(failedPercentMatch?.[1] || null)

  return {
    requests: parseNumber(requestsCountMatch?.[1] || null),
    errorRate: errorPercent != null ? errorPercent / 100 : null,
    requestDuration: {
      averageMs: parseNumber(avgMatch?.[1] || null),
      p95Ms: parseNumber(p95Match?.[1] || null),
      p99Ms: parseNumber(p99Match?.[1] || null),
    },
    httpReqsPerSecond: parseNumber(requestsRateMatch?.[1] || null),
    vusMax: parseNumber(vusValueMatch?.[1] || null),
  }
}

function mergeSummary(primary, fallback) {
  return {
    requests: primary.requests ?? fallback.requests,
    errorRate: primary.errorRate ?? fallback.errorRate,
    requestDuration: {
      averageMs: primary.requestDuration.averageMs ?? fallback.requestDuration.averageMs,
      p95Ms: primary.requestDuration.p95Ms ?? fallback.requestDuration.p95Ms,
      p99Ms: primary.requestDuration.p99Ms ?? fallback.requestDuration.p99Ms,
    },
    httpReqsPerSecond: primary.httpReqsPerSecond ?? fallback.httpReqsPerSecond,
    vusMax: primary.vusMax ?? fallback.vusMax,
  }
}

function extractSummary(summary, logs) {
  const fromJson = extractSummaryFromJson(summary)
  const fromLogs = extractSummaryFromLogs(logs)
  return mergeSummary(fromJson, fromLogs)
}

function buildPerformancePrompt(input, summary, logs) {
  return [
    'Voce e um engenheiro senior analisando um smoke de performance.',
    'Use as metricas abaixo para apontar gargalos, leitura inicial de risco e proximos passos tecnicos.',
    '',
    `Projeto: ${input.projectName || '-'}`,
    `Modulo: ${input.moduleName || '-'}`,
    `Ambiente: ${input.environment || '-'}`,
    `Teste: ${input.name || '-'}`,
    `URL: ${sanitizeUrlForLogs(input.url)}`,
    `Metodo: ${input.method}`,
    `Carga: ${input.vus} VUs por ${input.durationSeconds}s`,
    `Ramp-up: ${input.rampUpSeconds}s`,
    '',
    'Metricas resumidas',
    `- Requests: ${summary.requests ?? '-'}`,
    `- Erro (%): ${summary.errorRate != null ? (summary.errorRate * 100).toFixed(2) : '-'}`,
    `- Avg (ms): ${summary.requestDuration.averageMs?.toFixed?.(2) ?? '-'}`,
    `- P95 (ms): ${summary.requestDuration.p95Ms?.toFixed?.(2) ?? '-'}`,
    `- P99 (ms): ${summary.requestDuration.p99Ms?.toFixed?.(2) ?? '-'}`,
    `- Requests/s: ${summary.httpReqsPerSecond?.toFixed?.(2) ?? '-'}`,
    '',
    'Headers enviados',
    JSON.stringify(input.headers, null, 2),
    '',
    'Payload enviado',
    input.payload ? maskSensitiveText(input.payload) : '-',
    '',
    'Log resumido',
    limitText(maskSensitiveText(logs), 4000),
    '',
    'Quero que voce:',
    '1. Diga se esse resultado parece aceitavel para um smoke inicial.',
    '2. Aponte gargalos provaveis.',
    '3. Sugira se o problema parece infraestrutura, backend, query, integracao ou payload pesado.',
    '4. Liste proximos testes recomendados.',
  ].join('\n')
}

router.post('/run', async (req, res) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'qa-orbit-k6-'))
  const scriptPath = path.join(tmpDir, `${sanitizeFileSegment(req.body?.name, 'performance-smoke')}.js`)
  const summaryPath = path.join(tmpDir, 'summary.json')

  try {
    const parsedUrl = assertAllowedTargetUrl(req.body?.url)
    const method = String(req.body?.method || 'GET').trim().toUpperCase()
    const headers = parseHeadersInput(req.body?.headers)
    const payload = String(req.body?.payload || '').trim()
    const vus = parseVirtualUsers(req.body?.vus)
    const durationSeconds = parseDurationSeconds(req.body?.durationSeconds)
    const rampUpSeconds = parseRampUpSeconds(req.body?.rampUpSeconds, durationSeconds)

    const script = buildK6Script({
      targetUrl: parsedUrl.toString(),
      method,
      headers,
      payload,
      vus,
      durationSeconds,
      rampUpSeconds,
    })

    await fs.writeFile(scriptPath, script, 'utf-8')

    const args = ['run', '--summary-export', summaryPath, scriptPath]
    const command = process.platform === 'win32' ? 'k6.exe' : 'k6'
    const startedAt = new Date()
    const child = spawn(command, args, {
      cwd: tmpDir,
      shell: false,
      windowsHide: true,
    })

    let stdout = ''
    let stderr = ''

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString()
    })

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
    })

    const result = await new Promise((resolve) => {
      child.on('close', (code) => resolve({ code: code ?? 1 }))
      child.on('error', (error) => resolve({ code: 1, error }))
    })

    if (result.error?.code === 'ENOENT') {
      const error = new Error('k6 nao encontrado no ambiente. Instale o k6 para habilitar o Performance Smoke.')
      error.statusCode = 400
      throw error
    }

    const finishedAt = new Date()
    const sanitizedStdout = limitText(maskSensitiveText(stdout))
    const sanitizedStderr = limitText(maskSensitiveText(stderr))
    const logs = [sanitizedStdout, sanitizedStderr].filter(Boolean).join('\n')
    const rawSummary = await fs.readFile(summaryPath, 'utf-8').catch(() => '{}')
    const summary = extractSummary(JSON.parse(rawSummary || '{}'), logs)

    return res.json({
      ok: result.code === 0,
      status: result.code === 0 ? 'passed' : 'failed',
      command: `${command} ${args.join(' ')}`,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      stdout: sanitizedStdout,
      stderr: sanitizedStderr,
      summary,
      prompt: buildPerformancePrompt(
        {
          projectName: String(req.body?.projectName || ''),
          moduleName: String(req.body?.moduleName || ''),
          environment: String(req.body?.environment || ''),
          name: String(req.body?.name || ''),
          url: parsedUrl.toString(),
          method,
          headers,
          payload,
          vus,
          durationSeconds,
          rampUpSeconds,
        },
        summary,
        logs,
      ),
      warnings: parseInt(req.body?.vus, 10) > 50 || parseInt(req.body?.durationSeconds, 10) > 120
        ? ['Carga elevada para um smoke inicial. Confirme se o ambiente suporta esse volume.']
        : [],
    })
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error instanceof Error ? error.message : 'Nao foi possivel executar o Performance Smoke.',
    })
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined)
  }
})

export default router

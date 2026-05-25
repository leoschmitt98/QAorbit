export interface PerformanceSmokePayload {
  projectName: string
  moduleName: string
  environment: string
  name: string
  url: string
  method: string
  headers: string
  payload: string
  vus: number
  durationSeconds: number
  rampUpSeconds: number
}

export interface PerformanceSmokeResult {
  ok: boolean
  status: 'passed' | 'failed'
  command: string
  startedAt: string
  finishedAt: string
  durationMs: number
  stdout: string
  stderr: string
  summary: {
    requests: number | null
    errorRate: number | null
    requestDuration: {
      averageMs: number | null
      p95Ms: number | null
      p99Ms: number | null
    }
    httpReqsPerSecond: number | null
    vusMax: number | null
  }
  prompt: string
  warnings: string[]
}

export interface SecuritySmokePayload {
  projectName: string
  moduleName: string
  environment: string
  name: string
  url: string
  headers: string
}

export interface SecurityFinding {
  severity: 'low' | 'medium' | 'high'
  title: string
  evidence: string
  recommendation: string
  impact: string
  qaExplanation: string
  practicalPriority: 'corrigir primeiro' | 'recomendado' | 'monitorar'
  riskType: 'hardening' | 'possivel vulnerabilidade'
  likelyLayers: string[]
  investigateFirst: string[]
}

export interface SecuritySmokeResult {
  ok: boolean
  findings: SecurityFinding[]
  summary: {
    low: number
    medium: number
    high: number
  }
  overview: {
    topPriorities: string[]
    likelyOwners: string[]
    qaFriendlySummary: string
  }
  execution: {
    mode: 'baseline-passivo'
    durationMs: number
    requestCount: number
    checkedUrls: string[]
  }
  snapshot: {
    status: number
    headers: Record<string, string>
    bodyPreview: string
    allowHeader: string
    robotsStatus: number
    securityTxtStatus: number
    headStatus: number
    manifestStatus: number
    faviconStatus: number
  }
  warnings: string[]
  prompt: string
}

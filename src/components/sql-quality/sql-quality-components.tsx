import { AlertTriangle, CheckCircle2, Gauge, SearchCode, TrendingDown, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { StatCard } from '@/components/ui/stat-card'
import type { CatalogOption } from '@/services/catalog-api'
import type { DatabaseExplorerSchema } from '@/services/database-explorer-api'
import type {
  SqlQualityAnalysis,
  SqlQualityComparisonResult,
  SqlQualityFinding,
  SqlQualityPayload,
  SqlQualityQuery,
} from '@/services/sql-quality-analyzer-api'

const textareaClass = 'min-h-40 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 font-mono text-sm text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40'
const selectClass = 'h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40'

function riskBadge(risk: SqlQualityQuery['riskLevel']) {
  if (risk === 'critical') return <Badge tone="danger">Critico</Badge>
  if (risk === 'attention') return <Badge tone="warning">Atencao</Badge>
  return <Badge tone="success">Baixo risco</Badge>
}

export function SqlAnalysisForm({
  value,
  projects,
  schemas,
  busy,
  onChange,
  onPreview,
  onSave,
}: {
  value: SqlQualityPayload
  projects: CatalogOption[]
  schemas: DatabaseExplorerSchema[]
  busy: boolean
  onChange: (value: SqlQualityPayload) => void
  onPreview: () => void
  onSave: () => void
}) {
  const projectSchemas = schemas.filter((schema) => !value.projectId || schema.projectId === value.projectId)

  return (
    <Card className="space-y-5">
      <div>
        <p className="text-sm text-muted">Captura tecnica</p>
        <h2 className="font-display text-xl font-bold text-foreground">Nova analise SQL</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Input value={value.name} onChange={(event) => onChange({ ...value, name: event.target.value })} placeholder="Nome da analise" />
        <select
          value={value.projectId}
          onChange={(event) => onChange({ ...value, projectId: event.target.value, schemaId: '' })}
          className={selectClass}
        >
          <option value="">Selecione o projeto</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.nome}</option>)}
        </select>
        <select value={value.schemaId} onChange={(event) => onChange({ ...value, schemaId: event.target.value })} className={selectClass}>
          <option value="">Schema mais recente do projeto</option>
          {projectSchemas.map((schema) => <option key={schema.id} value={schema.id}>{schema.name}</option>)}
        </select>
        <select value={value.environment} onChange={(event) => onChange({ ...value, environment: event.target.value as SqlQualityPayload['environment'] })} className={selectClass}>
          {['Master', 'Hotfix', 'HML', 'Producao'].map((environment) => <option key={environment}>{environment}</option>)}
        </select>
        <select value={value.source} onChange={(event) => onChange({ ...value, source: event.target.value as SqlQualityPayload['source'] })} className={selectClass}>
          {['Profiler', 'Extended Events', 'Manual'].map((source) => <option key={source}>{source}</option>)}
        </select>
      </div>
      <div className="space-y-4">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Consultas SQL</span>
          <textarea
            value={value.rawSql}
            onChange={(event) => onChange({ ...value, rawSql: event.target.value })}
            className={textareaClass}
            placeholder={"SELECT * FROM Aluno WHERE CodigoAluno = '123';\nSELECT * FROM Curso WHERE Ativo = 'true';"}
          />
        </label>
        <label className="space-y-2">
          <span className="text-sm font-semibold text-foreground">Metricas opcionais</span>
          <textarea
            value={value.rawMetrics}
            onChange={(event) => onChange({ ...value, rawMetrics: event.target.value })}
            className={textareaClass}
            placeholder={'Query | Duration | CPU | Reads | Writes\nSELECT ... | 1450 | 620 | 18000 | 0'}
          />
        </label>
      </div>
      <p className="text-sm text-muted">
        O parser usa regras locais. Nenhuma consulta e executada e nenhum dado e enviado para IA externa.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={onPreview} disabled={busy || !value.rawSql.trim()}>
          <SearchCode className="mr-2 h-4 w-4" />
          Analisar captura
        </Button>
        <Button type="button" onClick={onSave} disabled={busy || !value.name.trim() || !value.projectId || !value.rawSql.trim()}>
          Salvar analise
        </Button>
      </div>
    </Card>
  )
}

export function SqlMetricsCards({ queries, comparison }: { queries: SqlQualityQuery[]; comparison?: SqlQualityComparisonResult | null }) {
  const findings = queries.flatMap((query) => query.findings)
  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
      <StatCard icon={SearchCode} label="Consultas analisadas" value={String(queries.length)} helper="capturas identificadas" />
      <StatCard icon={Gauge} label="Consultas criticas" value={String(queries.filter((query) => query.riskLevel === 'critical').length)} helper="por metricas ou tipagem" />
      <StatCard icon={AlertTriangle} label="Alertas de tipagem" value={String(findings.length)} helper="regras deterministicas" />
      <StatCard icon={TrendingDown} label="Melhorias" value={String(comparison?.summary.improved || 0)} helper="contra o Master" />
      <StatCard icon={TrendingUp} label="Pioras" value={String(comparison?.summary.worsened || 0)} helper="contra o Master" />
    </section>
  )
}

export function SqlQueriesTable({ queries }: { queries: SqlQualityQuery[] }) {
  return (
    <Card className="space-y-4">
      <div>
        <p className="text-sm text-muted">Ranking tecnico</p>
        <h2 className="font-display text-xl font-bold text-foreground">Consultas por criticidade</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-muted">
            <tr className="border-b border-border">
              <th className="px-3 py-3">Risco</th><th className="px-3 py-3">Tipo / objeto</th><th className="px-3 py-3">Duration</th>
              <th className="px-3 py-3">CPU</th><th className="px-3 py-3">Reads</th><th className="px-3 py-3">Writes</th><th className="px-3 py-3">SQL</th>
            </tr>
          </thead>
          <tbody>
            {[...queries].sort((left, right) => right.durationMs - left.durationMs).map((query, index) => (
              <tr key={query.id || `${query.normalizedSql}-${index}`} className="border-b border-border/60 align-top">
                <td className="px-3 py-4">{riskBadge(query.riskLevel)}</td>
                <td className="px-3 py-4 font-semibold text-foreground">{query.queryType}<p className="mt-1 text-xs text-muted">{query.mainObjectName || '-'}</p></td>
                <td className="px-3 py-4 text-foreground">{query.durationMs} ms</td>
                <td className="px-3 py-4 text-foreground">{query.cpuMs} ms</td>
                <td className="px-3 py-4 text-foreground">{query.reads}</td>
                <td className="px-3 py-4 text-foreground">{query.writes}</td>
                <td className="max-w-xl px-3 py-4"><pre className="whitespace-pre-wrap text-xs text-muted">{query.rawSql}</pre></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!queries.length ? <p className="text-sm text-muted">Analise uma captura para preencher o ranking.</p> : null}
    </Card>
  )
}

export function SqlFindingsTable({ findings }: { findings: SqlQualityFinding[] }) {
  return (
    <Card className="space-y-4">
      <div>
        <p className="text-sm text-muted">Qualidade e tipagem</p>
        <h2 className="font-display text-xl font-bold text-foreground">Findings encontrados</h2>
      </div>
      <div className="grid gap-3">
        {findings.map((item, index) => (
          <div key={item.id || `${item.findingType}-${index}`} className="rounded-2xl border border-border bg-black/20 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-foreground">{item.message}</p>
                <p className="mt-1 text-sm text-muted">
                  Campo: {item.fieldName || '-'} · Tipo esperado: {item.expectedType || '-'} · Valor: {item.detectedValue || '-'}
                </p>
              </div>
              <Badge tone={item.severity === 'critical' ? 'danger' : 'warning'}>{item.severity === 'critical' ? 'Critico' : 'Atencao'}</Badge>
            </div>
            <p className="mt-3 text-sm text-accent">{item.suggestion}</p>
          </div>
        ))}
        {!findings.length ? <p className="text-sm text-muted">Nenhum alerta de tipagem encontrado nas regras atuais.</p> : null}
      </div>
    </Card>
  )
}

export function SqlComparisonPanel({ result }: { result: SqlQualityComparisonResult | null }) {
  return (
    <Card className="space-y-4">
      <div>
        <p className="text-sm text-muted">Master x Hotfix/HML</p>
        <h2 className="font-display text-xl font-bold text-foreground">Comparacao de performance</h2>
      </div>
      {result ? (
        <div className="grid gap-3">
          {result.comparisons.map((item) => (
            <div key={`${item.masterQueryId}-${item.hotfixQueryId}`} className="space-y-4 rounded-2xl border border-border bg-black/20 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{item.mainObjectName || 'Consulta SQL'}</p>
                  <p className="mt-1 break-words text-xs text-muted">{item.normalizedSql}</p>
                </div>
                <Badge tone={item.status === 'improved' ? 'success' : item.status === 'worsened' ? 'danger' : 'neutral'}>
                  {item.status === 'improved' ? 'Melhorou' : item.status === 'worsened' ? 'Piorou' : 'Igual'}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <p className="rounded-xl border border-border/70 bg-white/[0.02] p-3 text-sm text-muted">Duration <span className="mt-1 block font-semibold text-foreground">{item.durationDiffPercent}%</span></p>
                <p className="rounded-xl border border-border/70 bg-white/[0.02] p-3 text-sm text-muted">Reads <span className="mt-1 block font-semibold text-foreground">{item.readsDiffPercent}%</span></p>
                <p className="rounded-xl border border-border/70 bg-white/[0.02] p-3 text-sm text-muted">CPU <span className="mt-1 block font-semibold text-foreground">{item.cpuDiffPercent}%</span></p>
              </div>
            </div>
          ))}
          {!result.comparisons.length ? <p className="text-sm text-muted">Nenhuma consulta semelhante foi encontrada entre as capturas.</p> : null}
        </div>
      ) : <p className="text-sm text-muted">Selecione uma analise Master e uma Hotfix/HML no historico para comparar.</p>}
    </Card>
  )
}

export function SqlTechnicalReportPreview({
  analysis,
  comparison,
}: {
  analysis: SqlQualityAnalysis
  comparison: SqlQualityComparisonResult | null
}) {
  const findings = analysis.queries.flatMap((query) => query.findings)
  const conclusion = analysis.criticalQueries > 0 || (comparison?.summary.worsened || 0) > 0
    ? 'A captura exige revisao tecnica antes da aprovacao do fluxo.'
    : 'A captura nao apresentou bloqueios criticos nas regras configuradas.'

  return (
    <Card className="space-y-5 border-accent/30" id="sql-quality-technical-report">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-accent">Evidencia tecnica</p>
          <h2 className="mt-2 font-display text-2xl font-bold text-foreground">{analysis.name}</h2>
          <p className="mt-1 text-sm text-muted">{analysis.projectName} · {analysis.environment} · {analysis.source}</p>
        </div>
        <Badge tone={analysis.criticalQueries > 0 ? 'danger' : 'success'}>{analysis.criticalQueries} critica(s)</Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-black/20 p-4"><p className="text-sm text-muted">Consultas</p><p className="mt-2 text-2xl font-bold text-foreground">{analysis.totalQueries}</p></div>
        <div className="rounded-2xl border border-border bg-black/20 p-4"><p className="text-sm text-muted">Findings</p><p className="mt-2 text-2xl font-bold text-foreground">{findings.length}</p></div>
        <div className="rounded-2xl border border-border bg-black/20 p-4"><p className="text-sm text-muted">Comparadas</p><p className="mt-2 text-2xl font-bold text-foreground">{comparison?.summary.total || 0}</p></div>
      </div>
      <div>
        <h3 className="font-semibold text-foreground">Top consultas lentas</h3>
        <div className="mt-3 grid gap-2">
          {[...analysis.queries].sort((left, right) => right.durationMs - left.durationMs).slice(0, 5).map((query) => (
            <p key={query.id || query.normalizedSql} className="rounded-xl bg-black/20 p-3 text-sm text-muted">
              {query.mainObjectName || query.queryType}: <span className="text-foreground">{query.durationMs} ms</span>, {query.reads} reads
            </p>
          ))}
        </div>
      </div>
      <div>
        <h3 className="font-semibold text-foreground">Conclusao sugerida</h3>
        <p className="mt-2 text-sm text-muted">{conclusion}</p>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted"><CheckCircle2 className="h-4 w-4 text-accent" /> Relatorio gerado apenas por regras locais do QA Orbit.</div>
    </Card>
  )
}

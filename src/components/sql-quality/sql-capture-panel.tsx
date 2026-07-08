import { useState } from 'react'
import { ClipboardPaste, Copy, Database, Play, RefreshCw, Square, Terminal, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import type { CatalogOption } from '@/services/catalog-api'
import type { DatabaseExplorerSchema } from '@/services/database-explorer-api'
import {
  finalizeSqlCaptureSession,
  generateSqlCaptureScripts,
  importSqlCaptureSession,
  startSqlCaptureSession,
  useSqlCaptureSessionsQuery,
  type SqlCaptureScripts,
  type SqlCaptureSession,
  type SqlQualityAnalysis,
  type SqlQualityEnvironment,
} from '@/services/sql-quality-analyzer-api'

type CaptureMode = 'manual' | 'assisted' | 'runner'

const selectClass = 'h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40'
const textareaClass = 'min-h-40 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 font-mono text-xs leading-5 text-foreground outline-none placeholder:text-muted/70 focus:border-accent/40'

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString('pt-BR') : '-'
}

function statusBadge(session: SqlCaptureSession) {
  if (session.status === 'imported') return <Badge tone="success">Importada</Badge>
  if (session.status === 'finalized') return <Badge tone="warning">Finalizada</Badge>
  return <Badge tone="info">Capturando</Badge>
}

export function SqlCapturePanel({
  projects,
  schemas,
  onOpenManual,
  onAnalysisImported,
}: {
  projects: CatalogOption[]
  schemas: DatabaseExplorerSchema[]
  onOpenManual: () => void
  onAnalysisImported: (analysis: SqlQualityAnalysis) => void
}) {
  const [mode, setMode] = useState<CaptureMode>('manual')
  const [message, setMessage] = useState('Escolha o modo de captura. Nenhuma consulta sera executada automaticamente.')
  const [busy, setBusy] = useState(false)
  const [scripts, setScripts] = useState<SqlCaptureScripts | null>(null)
  const [assisted, setAssisted] = useState({
    sessionName: 'QAOrbit_SQL_Capture',
    databaseName: '',
    minimumDurationMs: 100,
    environment: 'HML' as SqlQualityEnvironment,
  })
  const [runner, setRunner] = useState({
    projectId: '',
    schemaId: '',
    name: '',
    databaseName: '',
    minimumDurationMs: 100,
    environment: 'HML' as SqlQualityEnvironment,
    rawSql: '',
    rawMetrics: '',
  })
  const [activeSession, setActiveSession] = useState<SqlCaptureSession | null>(null)
  const sessionsQuery = useSqlCaptureSessionsQuery()
  const sessions = sessionsQuery.data ?? []
  const projectSchemas = schemas.filter((schema) => !runner.projectId || schema.projectId === runner.projectId)

  async function copyText(value: string, label: string) {
    await navigator.clipboard.writeText(value)
    setMessage(`${label} copiado.`)
  }

  async function handleGenerateScripts() {
    setBusy(true)
    try {
      const result = await generateSqlCaptureScripts(assisted)
      setScripts(result)
      setMessage('Scripts gerados. Revise e execute manualmente no SSMS com as permissoes adequadas.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel gerar os scripts.')
    } finally {
      setBusy(false)
    }
  }

  async function handleStartSession() {
    setBusy(true)
    try {
      const session = await startSqlCaptureSession(runner)
      setActiveSession(session)
      await sessionsQuery.refetch()
      setMessage(`Captura iniciada. CaptureId: ${session.captureId}. Execute agora o fluxo no sistema alvo.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel iniciar a sessao.')
    } finally {
      setBusy(false)
    }
  }

  async function handleFinalizeSession() {
    if (!activeSession) return
    setBusy(true)
    try {
      const session = await finalizeSqlCaptureSession(activeSession.captureId)
      setActiveSession(session)
      await sessionsQuery.refetch()
      setMessage('Janela de captura finalizada. Cole abaixo o resultado obtido via Extended Events ou outra fonte autorizada.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel finalizar a sessao.')
    } finally {
      setBusy(false)
    }
  }

  async function handleImportSession() {
    if (!activeSession) return
    setBusy(true)
    try {
      const result = await importSqlCaptureSession(activeSession.captureId, {
        projectId: runner.projectId || activeSession.projectId,
        schemaId: runner.schemaId,
        analysisName: runner.name || activeSession.name,
        rawSql: runner.rawSql,
        rawMetrics: runner.rawMetrics,
      })
      setActiveSession(result.session)
      await sessionsQuery.refetch()
      onAnalysisImported(result.analysis)
      setMessage(`Resultado importado e relacionado a analise ${result.analysis.name}.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel importar o resultado.')
    } finally {
      setBusy(false)
    }
  }

  function selectSession(session: SqlCaptureSession) {
    setActiveSession(session)
    setRunner((current) => ({
      ...current,
      projectId: session.projectId,
      name: session.name,
      databaseName: session.databaseName,
      minimumDurationMs: session.minimumDurationMs,
      environment: session.environment,
      rawSql: session.rawSql,
      rawMetrics: session.rawMetrics,
    }))
    setMode('runner')
    setMessage(`Sessao ${session.captureId} carregada.`)
  }

  return (
    <div className="space-y-6">
      <Card className="border-accent/25 bg-accent/10">
        <div className="flex gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">Onde a consulta SQL acontece</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              O console do navegador enxerga requisicoes HTTP e codigo executado na pagina, mas nao enxerga as consultas SQL executadas pelo backend.
              A captura precisa ocorrer no servidor de banco, por ferramentas como SQL Profiler ou Extended Events, ou por uma integracao local autorizada.
            </p>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'manual', label: 'Importacao Manual', icon: ClipboardPaste },
          { id: 'assisted', label: 'Captura Assistida', icon: Terminal },
          { id: 'runner', label: 'Runner Local', icon: Play },
        ].map(({ id, label, icon: Icon }) => (
          <Button key={id} type="button" variant={mode === id ? 'primary' : 'secondary'} onClick={() => setMode(id as CaptureMode)}>
            <Icon className="mr-2 h-4 w-4" />
            {label}
          </Button>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-white/[0.03] p-4 text-sm text-muted">{message}</div>

      {mode === 'manual' ? (
        <Card className="space-y-4">
          <div>
            <p className="text-sm text-muted">Fluxo atual</p>
            <h2 className="font-display text-xl font-bold text-foreground">Importar consultas manualmente</h2>
          </div>
          <p className="text-sm leading-6 text-muted">
            Capture as consultas por uma ferramenta autorizada, copie o SQL e as metricas e use o formulario de Nova analise. Esse modo nao acessa o banco.
          </p>
          <Button type="button" onClick={onOpenManual}>
            <ClipboardPaste className="mr-2 h-4 w-4" />
            Abrir importacao manual
          </Button>
        </Card>
      ) : null}

      {mode === 'assisted' ? (
        <div className="space-y-6">
          <Card className="space-y-5">
            <div>
              <p className="text-sm text-muted">Extended Events</p>
              <h2 className="font-display text-xl font-bold text-foreground">Gerar scripts de captura</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Input value={assisted.sessionName} onChange={(event) => setAssisted((current) => ({ ...current, sessionName: event.target.value }))} placeholder="Nome da sessao" />
              <Input value={assisted.databaseName} onChange={(event) => setAssisted((current) => ({ ...current, databaseName: event.target.value }))} placeholder="Database" />
              <Input type="number" min="0" value={String(assisted.minimumDurationMs)} onChange={(event) => setAssisted((current) => ({ ...current, minimumDurationMs: Number(event.target.value || 0) }))} placeholder="Duracao minima (ms)" />
              <select value={assisted.environment} onChange={(event) => setAssisted((current) => ({ ...current, environment: event.target.value as SqlQualityEnvironment }))} className={selectClass}>
                {['Master', 'Hotfix', 'HML', 'Producao'].map((environment) => <option key={environment}>{environment}</option>)}
              </select>
            </div>
            <Button type="button" onClick={() => void handleGenerateScripts()} disabled={busy || !assisted.databaseName.trim()}>
              <Terminal className="mr-2 h-4 w-4" />
              Gerar scripts
            </Button>
          </Card>

          {scripts ? (
            <div className="space-y-6">
              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="text-sm text-muted">Etapa 1</p><h3 className="font-semibold text-foreground">Criar e iniciar sessao</h3></div>
                  <Button type="button" variant="secondary" onClick={() => void copyText(scripts.startScript, 'Script de inicio')}><Copy className="mr-2 h-4 w-4" />Copiar</Button>
                </div>
                <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{scripts.startScript}</pre>
              </Card>
              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="text-sm text-muted">Etapa 2</p><h3 className="font-semibold text-foreground">Consultar e parar sessao</h3></div>
                  <Button type="button" variant="secondary" onClick={() => void copyText(scripts.stopAndReadScript, 'Script de consulta e parada')}><Copy className="mr-2 h-4 w-4" />Copiar</Button>
                </div>
                <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">{scripts.stopAndReadScript}</pre>
              </Card>
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'runner' ? (
        <div className="space-y-6">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Janela temporal local</p>
                <h2 className="font-display text-xl font-bold text-foreground">Sessao com CaptureId</h2>
              </div>
              {activeSession ? statusBadge(activeSession) : <Badge>Sem sessao</Badge>}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Input value={runner.name} onChange={(event) => setRunner((current) => ({ ...current, name: event.target.value }))} placeholder="Nome da sessao" disabled={activeSession?.status === 'recording'} />
              <Input value={runner.databaseName} onChange={(event) => setRunner((current) => ({ ...current, databaseName: event.target.value }))} placeholder="Database" disabled={activeSession?.status === 'recording'} />
              <select value={runner.projectId} onChange={(event) => setRunner((current) => ({ ...current, projectId: event.target.value, schemaId: '' }))} className={selectClass} disabled={activeSession?.status === 'recording'}>
                <option value="">Projeto para relacionar</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.nome}</option>)}
              </select>
              <select value={runner.schemaId} onChange={(event) => setRunner((current) => ({ ...current, schemaId: event.target.value }))} className={selectClass}>
                <option value="">Schema mais recente do projeto</option>
                {projectSchemas.map((schema) => <option key={schema.id} value={schema.id}>{schema.name}</option>)}
              </select>
              <select value={runner.environment} onChange={(event) => setRunner((current) => ({ ...current, environment: event.target.value as SqlQualityEnvironment }))} className={selectClass} disabled={activeSession?.status === 'recording'}>
                {['Master', 'Hotfix', 'HML', 'Producao'].map((environment) => <option key={environment}>{environment}</option>)}
              </select>
              <Input type="number" min="0" value={String(runner.minimumDurationMs)} onChange={(event) => setRunner((current) => ({ ...current, minimumDurationMs: Number(event.target.value || 0) }))} placeholder="Duracao minima (ms)" disabled={activeSession?.status === 'recording'} />
            </div>

            {activeSession ? (
              <div className="rounded-2xl border border-accent/25 bg-accent/10 p-4 text-sm text-muted">
                <p><span className="font-semibold text-foreground">CaptureId:</span> {activeSession.captureId}</p>
                <p className="mt-1"><span className="font-semibold text-foreground">Inicio:</span> {formatDate(activeSession.startedAt)}</p>
                <p className="mt-1"><span className="font-semibold text-foreground">Fim:</span> {formatDate(activeSession.finishedAt)}</p>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void handleStartSession()} disabled={busy || activeSession?.status === 'recording' || !runner.name.trim() || !runner.databaseName.trim()}>
                <Play className="mr-2 h-4 w-4" />Iniciar captura
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleFinalizeSession()} disabled={busy || activeSession?.status !== 'recording'}>
                <Square className="mr-2 h-4 w-4" />Finalizar captura
              </Button>
            </div>

            {activeSession && activeSession.status !== 'recording' ? (
              <div className="space-y-4 border-t border-border pt-5">
                <p className="text-sm text-muted">
                  Nesta versao, o Runner registra o intervalo, mas nao consulta DMVs ou Extended Events sozinho. Cole o resultado autorizado para relaciona-lo ao CaptureId.
                </p>
                <textarea value={runner.rawSql} onChange={(event) => setRunner((current) => ({ ...current, rawSql: event.target.value }))} className={textareaClass} placeholder="Consultas SQL capturadas" />
                <textarea value={runner.rawMetrics} onChange={(event) => setRunner((current) => ({ ...current, rawMetrics: event.target.value }))} className={textareaClass} placeholder="Query | Duration | CPU | Reads | Writes" />
                <Button type="button" onClick={() => void handleImportSession()} disabled={busy || !runner.rawSql.trim() || activeSession.status === 'imported'}>
                  <Upload className="mr-2 h-4 w-4" />Importar e criar analise
                </Button>
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm text-muted">Historico</p><h2 className="font-display text-xl font-bold text-foreground">Sessoes recentes</h2></div>
              <Button type="button" variant="secondary" onClick={() => void sessionsQuery.refetch()}><RefreshCw className="h-4 w-4" /></Button>
            </div>
            <div className="grid gap-3">
              {sessions.map((session) => (
                <button key={session.id} type="button" onClick={() => selectSession(session)} className="rounded-2xl border border-border bg-black/20 p-4 text-left transition hover:border-accent/30">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="font-semibold text-foreground">{session.name}</p><p className="mt-1 text-sm text-muted">{session.databaseName} · {session.environment}</p></div>
                    {statusBadge(session)}
                  </div>
                  <p className="mt-2 break-all text-xs text-muted">{session.captureId}</p>
                  <p className="mt-1 text-xs text-muted">{formatDate(session.startedAt)}</p>
                </button>
              ))}
              {!sessions.length ? <p className="text-sm text-muted">{sessionsQuery.isLoading ? 'Carregando...' : 'Nenhuma sessao registrada.'}</p> : null}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  )
}

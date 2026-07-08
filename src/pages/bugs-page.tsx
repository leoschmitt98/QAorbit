import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoadingState } from '@/components/shared/loading-state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SectionHeader } from '@/components/ui/section-header'
import { StatusBadge } from '@/components/ui/status-badge'
import { useProjectScope } from '@/hooks/use-project-scope'
import { useWorkspaceScope } from '@/hooks/use-workspace-scope'
import { downloadSelectedBugsDocx, useBugsQuery } from '@/services/bug-api'
import { formatDate } from '@/utils/format'

export function BugsPage() {
  const { selectedProjectId } = useProjectScope()
  const { visibility } = useWorkspaceScope()
  const { data, isLoading } = useBugsQuery(visibility)
  const [search, setSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [selectedBugIds, setSelectedBugIds] = useState<string[]>([])
  const [isExporting, setIsExporting] = useState(false)
  const [exportMessage, setExportMessage] = useState('Marque os bugs que devem entrar no documento consolidado.')

  const filtered = useMemo(
    () =>
      (data ?? []).filter((bug) => {
        if (selectedProjectId && bug.projectId !== selectedProjectId) return false
        if (moduleFilter && bug.moduleId !== moduleFilter) return false
        return [bug.id, bug.ticketId, bug.title, bug.status, bug.projectName, bug.moduleName, bug.ownerName]
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase())
      }),
    [data, moduleFilter, search, selectedProjectId],
  )

  const moduleOptions = useMemo(() => {
    const options = new Map<string, string>()
    for (const bug of data ?? []) {
      if (selectedProjectId && bug.projectId !== selectedProjectId) continue
      if (!bug.moduleId) continue
      options.set(bug.moduleId, bug.moduleName || bug.moduleId)
    }
    return Array.from(options, ([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name))
  }, [data, selectedProjectId])

  useEffect(() => {
    if (!moduleFilter) return
    if (!moduleOptions.some((module) => module.id === moduleFilter)) setModuleFilter('')
  }, [moduleFilter, moduleOptions])

  const filteredIds = useMemo(() => filtered.map((bug) => bug.id), [filtered])
  const selectedFilteredCount = selectedBugIds.filter((bugId) => filteredIds.includes(bugId)).length
  const allFilteredSelected = filtered.length > 0 && selectedFilteredCount === filtered.length

  function toggleBugSelection(bugId: string, checked: boolean) {
    setSelectedBugIds((current) =>
      checked ? Array.from(new Set([...current, bugId])) : current.filter((selectedBugId) => selectedBugId !== bugId),
    )
  }

  function toggleAllFiltered(checked: boolean) {
    setSelectedBugIds((current) => {
      if (checked) return Array.from(new Set([...current, ...filteredIds]))
      return current.filter((bugId) => !filteredIds.includes(bugId))
    })
  }

  async function handleExportSelected() {
    if (selectedBugIds.length === 0) {
      setExportMessage('Selecione pelo menos um bug para gerar o documento consolidado.')
      return
    }

    setIsExporting(true)
    try {
      await downloadSelectedBugsDocx(selectedBugIds)
      setExportMessage(`Documento consolidado gerado com ${selectedBugIds.length} bug(s) selecionado(s).`)
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : 'Nao foi possivel gerar o documento consolidado.')
    } finally {
      setIsExporting(false)
    }
  }

  function bugContextLabel(bug: { ticketId?: string; projectName: string; moduleName: string }) {
    return `${bug.ticketId ? `chamado ${bug.ticketId}` : 'bug avulso'} · ${bug.projectName} · ${bug.moduleName}`
  }

  if (isLoading) return <LoadingState />

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Registro de bugs"
        title="Bugs e chamados de QA"
        description="Crie bugs avulsos ou vincule a chamados salvos, detalhe a reproducao e gere Word individual ou consolidado para o time de desenvolvimento."
        action={
          <Link to="/bugs/new">
            <Button>Novo bug</Button>
          </Link>
        }
      />

      <Card className="grid gap-4 md:grid-cols-2">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por ID do bug, chamado, titulo, projeto, modulo, QA ou status..."
        />
        <select
          value={moduleFilter}
          onChange={(event) => setModuleFilter(event.target.value)}
          className="h-12 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none focus:border-accent/40"
        >
          <option value="">Todos os modulos</option>
          {moduleOptions.map((module) => (
            <option key={module.id} value={module.id}>
              {module.name}
            </option>
          ))}
        </select>
        <div className="rounded-2xl border border-border bg-white/[0.02] px-4 py-3 text-sm text-muted">
          {filtered.length} bug(s) encontrado(s)
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="space-y-2">
          <label className="flex items-center gap-3 text-sm font-semibold text-foreground">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={(event) => toggleAllFiltered(event.target.checked)}
              className="h-4 w-4 accent-[#38bdf8]"
            />
            Selecionar todos os bugs filtrados
          </label>
          <p className="text-sm text-muted">
            {selectedBugIds.length} bug(s) selecionado(s). {exportMessage}
          </p>
        </div>
        <Button onClick={() => void handleExportSelected()} disabled={isExporting || selectedBugIds.length === 0}>
          {isExporting ? 'Gerando DOC...' : 'Gerar DOC dos selecionados'}
        </Button>
      </Card>

      {filtered.length > 0 ? (
        <section className="grid gap-4">
          {filtered.map((bug) => (
            <Card key={bug.id} className="space-y-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex gap-4">
                  <label className="mt-2 flex h-5 w-5 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={selectedBugIds.includes(bug.id)}
                      onChange={(event) => toggleBugSelection(bug.id, event.target.checked)}
                      className="h-4 w-4 accent-[#38bdf8]"
                      aria-label={`Selecionar bug ${bug.id}`}
                    />
                  </label>
                  <div>
                    <p className="font-display text-2xl font-bold text-foreground">{bug.title}</p>
                    <p className="mt-2 text-sm text-muted">
                      {bug.id} · {bugContextLabel(bug)}
                    </p>
                    {bug.ownerName ? (
                      <p className="mt-1 text-xs uppercase tracking-[0.16em] text-muted">QA responsavel: {bug.ownerName}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge value={bug.status} />
                  <StatusBadge value={bug.priority} />
                </div>
              </div>

              <div className="grid gap-4 xl:grid-cols-4">
                <InfoBlock label="Severidade" value={bug.severity} />
                <InfoBlock label="Criado em" value={formatDate(bug.createdAt)} />
                <InfoBlock label="Atualizado em" value={formatDate(bug.updatedAt)} />
                <div className="flex items-end">
                  <Link to={`/bugs/${encodeURIComponent(bug.id)}`} className="text-sm font-semibold text-accent">
                    Editar bug
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </section>
      ) : (
        <Card className="space-y-3">
          <p className="font-display text-2xl font-bold text-foreground">Nenhum bug registrado ainda</p>
          <p className="text-sm text-muted">
            Crie o primeiro bug avulso ou vincule um chamado salvo para centralizar contexto, reproducao e devolutiva para desenvolvimento.
          </p>
        </Card>
      )}
    </div>
  )
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-white/[0.02] p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-semibold text-foreground">{value}</p>
    </div>
  )
}

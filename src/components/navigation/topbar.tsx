import { useEffect } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useProjectScope } from '@/hooks/use-project-scope'
import { useWorkspaceScope } from '@/hooks/use-workspace-scope'
import { useCatalogProjectsQuery } from '@/services/catalog-api'

export function Topbar() {
  const { clearSelectedProjectId, selectedProjectId, setSelectedProjectId } = useProjectScope()
  const { visibility, setVisibility, canSwitchVisibility } = useWorkspaceScope()
  const projectsQuery = useCatalogProjectsQuery()

  useEffect(() => {
    if (projectsQuery.isLoading || !selectedProjectId) return
    const projectExists = (projectsQuery.data ?? []).some((project) => project.id === selectedProjectId)
    if (!projectExists) {
      clearSelectedProjectId()
    }
  }, [clearSelectedProjectId, projectsQuery.data, projectsQuery.isLoading, selectedProjectId])

  return (
    <header translate="no" className="notranslate sticky top-0 z-20 border-b border-border bg-background/80 px-4 py-4 backdrop-blur-xl lg:px-8">
      <div className="grid w-full gap-3 md:grid-cols-2 xl:grid-cols-3">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-muted/70" />
          <Input className="pl-11" placeholder="Buscar fluxo, blueprint, suite, seletor ou execucao..." />
        </div>
        <label className="flex min-w-0 flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted/80">Projeto de automacao</span>
          <select
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
            className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none transition focus:border-accent/40"
          >
            <option value="">Todos os projetos automatizados</option>
            {(projectsQuery.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>{project.nome}</option>
            ))}
          </select>
        </label>
        {canSwitchVisibility ? (
          <label className="flex min-w-0 flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted/80">Escopo de automacao</span>
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value === 'all' ? 'all' : 'mine')}
              className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none transition focus:border-accent/40"
            >
              <option value="mine">Minhas automacoes</option>
              <option value="all">Automacoes do time</option>
            </select>
          </label>
        ) : null}
      </div>
    </header>
  )
}

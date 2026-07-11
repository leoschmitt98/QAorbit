import { ChevronDown, Code2, FolderKanban, LayoutDashboard, LogOut, Map, PlaySquare, RadioTower, Settings, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { cn } from '@/utils/cn'

interface NavigationItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const items: NavigationItem[] = [
  { to: '/', label: 'Dashboard Automation', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'Projetos', icon: FolderKanban },
  { to: '/automation/smart-recorder', label: 'Smart Recorder', icon: RadioTower },
  { to: '/automation/blueprint', label: 'Blueprint de Automacao', icon: Map },
  { to: '/automation/automation-builder', label: 'Automation Builder', icon: Code2 },
  { to: '/automation/qa-runner', label: 'QA Runner', icon: PlaySquare },
  { to: '/settings', label: 'Configuracoes', icon: Settings },
]

interface SidebarProps {
  collapsed?: boolean
  onToggle?: () => void
}

export function Sidebar({ collapsed = false, onToggle }: SidebarProps) {
  const { logout, user } = useAuth()

  return (
    <aside
      translate="no"
      className={cn(
        'notranslate w-full border-b border-border bg-black/35 px-4 py-4 backdrop-blur-xl lg:min-h-screen lg:border-b-0 lg:border-r',
        collapsed ? 'lg:w-24' : 'lg:w-72',
      )}
    >
      <div className={cn('flex items-center px-2 pb-6', collapsed ? 'justify-center' : 'gap-3')}>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent-soft font-display text-lg font-bold text-background shadow-glow">
          Q
        </div>
        {!collapsed ? (
          <div>
            <p className="font-display text-lg font-bold text-foreground">QA Orbit Automation</p>
            <p className="text-xs uppercase tracking-[0.2em] text-muted">Workspace de Automacao</p>
          </div>
        ) : null}
      </div>

      <div className={cn('grid gap-2 pb-5', collapsed ? 'justify-items-center' : 'px-2')}>
        {!collapsed ? (
          <div className="rounded-2xl border border-border bg-white/[0.03] px-4 py-3">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name || 'Usuario'}</p>
            <p className="mt-1 truncate text-xs uppercase tracking-[0.12em] text-muted">
              {user?.role || 'qa'} - automacao de testes
            </p>
          </div>
        ) : null}

        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
              collapsed ? 'h-11 w-11 justify-center px-0 py-0' : 'gap-3',
            )}
            title={collapsed ? 'Expandir menu' : undefined}
          >
            <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', collapsed ? '-rotate-90' : 'rotate-90')} />
            <span className={cn(collapsed ? 'sr-only' : 'inline')}>{collapsed ? 'Expandir menu' : 'Menu compacto'}</span>
          </button>
        ) : null}
      </div>

      <nav className="grid gap-2">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
                collapsed ? 'justify-center' : 'gap-3',
                isActive && 'border border-accent/30 bg-accent/12 text-foreground shadow-glow',
              )
            }
            aria-label={label}
            title={collapsed ? label : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className={cn(collapsed ? 'sr-only' : 'inline')}>{label}</span>
          </NavLink>
        ))}

        <div className={cn('my-1 border-t border-border/70', collapsed ? 'mx-2' : 'mx-3')} />

        <button
          type="button"
          onClick={() => void logout()}
          className={cn(
            'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
            collapsed ? 'justify-center' : 'gap-3',
          )}
          aria-label="Sair"
          title={collapsed ? 'Sair' : undefined}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className={cn(collapsed ? 'sr-only' : 'inline')}>Sair</span>
        </button>
      </nav>

      {!collapsed ? (
        <div className="mt-8 rounded-3xl border border-accent/20 bg-gradient-to-br from-accent/10 to-accent-soft/8 p-4">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Fluxo principal</p>
          <p className="mt-3 text-sm font-semibold text-foreground">Planejar {'->'} Gravar {'->'} Gerar {'->'} Executar</p>
          <p className="mt-2 text-sm text-muted">
            Capture seletores, consolide blueprints, gere codigo e rode suites automatizadas em um unico ambiente.
          </p>
        </div>
      ) : null}
    </aside>
  )
}

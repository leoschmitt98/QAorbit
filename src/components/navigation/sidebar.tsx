import { useEffect, useState } from 'react'
import {
  Bell,
  Bot,
  Bug,
  ChevronDown,
  ClipboardList,
  Code2,
  Database,
  ExternalLink,
  FileStack,
  FolderKanban,
  History,
  LayoutDashboard,
  Settings,
  ListChecks,
  PlaySquare,
  RadioTower,
  Workflow,
  FileSearch,
  FlaskConical,
  Gauge,
  Home,
  LogOut,
  Monitor,
  ShieldCheck,
  SearchCode,
  Sparkles,
  TestTube2,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { QA_ORBIT_INSTRUCTOR_GPT_URL } from '@/config/external-links'
import { useAuth } from '@/hooks/use-auth'
import { useWorkspaceScope } from '@/hooks/use-workspace-scope'
import { cn } from '@/utils/cn'

interface NavigationItem {
  to: string
  label: string
  icon: LucideIcon
}

interface NavigationGroup {
  id: string
  label: string
  icon: LucideIcon
  items: NavigationItem[]
}

const primaryItems: NavigationItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/agents', label: 'Central de Agentes', icon: Bot },
]

const navigationGroups: NavigationGroup[] = [
  {
    id: 'labs',
    label: 'QA Orbit Labs',
    icon: FlaskConical,
    items: [
      { to: '/labs', label: 'Inicio', icon: Home },
      { to: '/labs/laboratorios', label: 'Labs', icon: FlaskConical },
      { to: '/labs/ambientes', label: 'Ambientes', icon: Monitor },
      { to: '/labs/ferramentas', label: 'Ferramentas', icon: Wrench },
      { to: '/labs/progresso', label: 'Meu Progresso', icon: Trophy },
    ],
  },
  {
    id: 'automation',
    label: 'Automacao',
    icon: Wrench,
    items: [
      { to: '/automation/blueprint', label: 'Blueprint de Automacao', icon: Bot },
      { to: '/automation/automation-builder', label: 'Automation Builder', icon: Code2 },
      { to: '/automation/smart-recorder', label: 'Smart Recorder', icon: RadioTower },
      { to: '/automation/qa-runner', label: 'QA Runner', icon: PlaySquare },
    ],
  },
  {
    id: 'test-management',
    label: 'Gestao de Testes',
    icon: ClipboardList,
    items: [
      { to: '/analysis/new', label: 'Nova Analise', icon: Workflow },
      { to: '/projects', label: 'Projetos', icon: FolderKanban },
      { to: '/demandas', label: 'Demandas', icon: ClipboardList },
      { to: '/functional-base', label: 'Base Funcional', icon: FileStack },
      { to: '/test-plans', label: 'Test Plans', icon: ListChecks },
    ],
  },
  {
    id: 'history',
    label: 'Execucao e Historico',
    icon: History,
    items: [
      { to: '/flows/history', label: 'Historico de Fluxos', icon: History },
      { to: '/historical-tests', label: 'Historico de Testes', icon: History },
    ],
  },
  {
    id: 'data',
    label: 'Dados e Banco',
    icon: Database,
    items: [
      { to: '/database-explorer', label: 'Database Explorer', icon: Database },
      { to: '/dados-banco/sql-quality-analyzer', label: 'SQL Quality Analyzer', icon: SearchCode },
      { to: '/database-tests', label: 'Testes com Banco', icon: Database },
    ],
  },
  {
    id: 'bugs',
    label: 'Bugs e Investigacao',
    icon: Bug,
    items: [
      { to: '/bugs', label: 'Bugs / Chamados', icon: Bug },
      { to: '/bugs/investigation', label: 'Investigacao de Bug', icon: FileSearch },
    ],
  },
  {
    id: 'technical-tests',
    label: 'Testes Tecnicos',
    icon: TestTube2,
    items: [
      { to: '/technical/performance-smoke', label: 'Performance Smoke', icon: Gauge },
      { to: '/technical/security-smoke', label: 'Security Smoke', icon: ShieldCheck },
    ],
  },
]

const footerItems: NavigationItem[] = [
  { to: '/settings', label: 'Configuracoes', icon: Settings },
]

interface SidebarProps {
  collapsed?: boolean
  onToggle?: () => void
}

export function Sidebar({ collapsed = false, onToggle }: SidebarProps) {
  const { pathname } = useLocation()
  const { logout, user } = useAuth()
  const { visibility } = useWorkspaceScope()
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const activeGroup = navigationGroups.find((group) => group.items.some((item) => pathname.startsWith(item.to)))
    if (!activeGroup) return

    setOpenGroups((current) => (current[activeGroup.id] ? current : { ...current, [activeGroup.id]: true }))
  }, [pathname])

  function toggleGroup(groupId: string) {
    if (collapsed) {
      setOpenGroups((current) => ({ ...current, [groupId]: true }))
      onToggle?.()
      return
    }

    setOpenGroups((current) => ({ ...current, [groupId]: !current[groupId] }))
  }

  function renderItem({ to, label, icon: Icon }: NavigationItem, nested = false) {
    return (
      <NavLink
        key={to}
        to={to}
        end={to === '/' || to === '/labs'}
        className={({ isActive }) =>
          cn(
            'flex items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
            collapsed ? 'justify-center' : 'gap-3',
            nested && !collapsed && 'ml-3 border-l border-border/70 pl-5',
            isActive && 'border border-accent/30 bg-accent/12 text-foreground shadow-glow',
          )
        }
        aria-label={label}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className={cn(collapsed ? 'sr-only' : 'inline')}>{label}</span>
      </NavLink>
    )
  }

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
            <p className="font-display text-lg font-bold text-foreground">QA Orbit</p>
            <p className="text-xs uppercase tracking-[0.2em] text-muted">QA Operational Workspace</p>
          </div>
        ) : null}
      </div>

      <div className={cn('grid gap-2 pb-5', collapsed ? 'justify-items-center' : 'px-2')}>
        {!collapsed ? (
          <div className="rounded-2xl border border-border bg-white/[0.03] px-4 py-3">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name || 'Usuario'}</p>
            <p className="mt-1 truncate text-xs uppercase tracking-[0.12em] text-muted">
              {user?.role || 'qa'} · {visibility === 'all' ? 'visao geral' : 'meu workspace'}
            </p>
          </div>
        ) : null}

        <div className="grid w-full gap-2">
          <button
            type="button"
            className={cn(
              'relative flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
              collapsed ? 'h-11 w-11 justify-center px-0 py-0' : 'gap-3',
            )}
            aria-label="Notificacoes"
            title={collapsed ? 'Notificacoes' : undefined}
          >
            <Bell className="h-4 w-4" />
            <span className={cn(collapsed ? 'sr-only' : 'inline')}>Notificacoes</span>
            <span className={cn('h-2 w-2 rounded-full bg-accent', collapsed ? 'absolute right-2 top-2' : 'ml-auto')} />
          </button>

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

        <a
          href={QA_ORBIT_INSTRUCTOR_GPT_URL}
          target="_blank"
          rel="noreferrer noopener"
          className={cn(
            'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-muted transition hover:bg-white/[0.04] hover:text-foreground',
            collapsed ? 'h-11 w-11 justify-center px-0 py-0' : 'gap-3',
          )}
          aria-label="Instrutor QA Orbit"
          title={collapsed ? 'Instrutor QA Orbit' : undefined}
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          <span className={cn(collapsed ? 'sr-only' : 'inline')}>Instrutor QA Orbit</span>
        </a>

        <Link
          to="/analysis/new"
          className={cn(
            'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium transition',
            collapsed ? 'h-11 w-11 justify-center px-0 py-0' : 'gap-3',
            pathname === '/analysis/new'
              ? 'border border-accent/30 bg-accent/12 text-foreground shadow-glow'
              : 'text-muted hover:bg-white/[0.04] hover:text-foreground',
          )}
          aria-label="Nova analise"
          title={collapsed ? 'Nova analise' : undefined}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className={cn(collapsed ? 'sr-only' : 'inline')}>Nova analise</span>
        </Link>
      </div>

      <nav className="grid gap-2">
        {primaryItems.map((item) => renderItem(item))}

        <div className={cn('my-1 border-t border-border/70', collapsed ? 'mx-2' : 'mx-3')} />

        {navigationGroups.map((group) => {
          const GroupIcon = group.icon
          const isOpen = Boolean(openGroups[group.id])
          const isActive = group.items.some((item) => pathname.startsWith(item.to))

          return (
            <div key={group.id} className="grid gap-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={cn(
                  'flex w-full items-center rounded-2xl px-4 py-3 text-sm font-semibold text-muted transition hover:bg-white/[0.04] hover:text-foreground',
                  collapsed ? 'justify-center' : 'gap-3',
                  isActive && 'bg-white/[0.04] text-foreground',
                )}
                aria-expanded={isOpen}
                aria-controls={`sidebar-group-${group.id}`}
                title={collapsed ? group.label : undefined}
              >
                <GroupIcon className="h-4 w-4 shrink-0" />
                {!collapsed ? (
                  <>
                    <span className="flex-1 text-left">{group.label}</span>
                    <span className="text-xs font-medium text-muted">{group.items.length}</span>
                    <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
                  </>
                ) : (
                  <span className="sr-only">{group.label}</span>
                )}
              </button>

              {!collapsed && isOpen ? (
                <div id={`sidebar-group-${group.id}`} className="grid gap-1">
                  {group.items.map((item) => renderItem(item, true))}
                </div>
              ) : null}
            </div>
          )
        })}

        <div className={cn('my-1 border-t border-border/70', collapsed ? 'mx-2' : 'mx-3')} />

        {footerItems.map((item) => renderItem(item))}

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
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Health Check</p>
          <p className="mt-3 text-sm font-semibold text-foreground">Workspace operacional ativo</p>
          <p className="mt-2 text-sm text-muted">
            Ultimo sync funcional executado hoje, 09:10, com 98.2% de consistencia entre bug, regra e prompt.
          </p>
        </div>
      ) : null}
    </aside>
  )
}

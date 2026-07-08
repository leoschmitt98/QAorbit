import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ProjectScopeProvider } from '@/hooks/use-project-scope'
import { WorkspaceScopeProvider } from '@/hooks/use-workspace-scope'
import { Sidebar } from '@/components/navigation/sidebar'
import { Topbar } from '@/components/navigation/topbar'

export function AppShell() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  useEffect(() => {
    const storedValue = window.localStorage.getItem('qa-orbit-sidebar-collapsed')
    setIsSidebarCollapsed(storedValue === 'true')
  }, [])

  useEffect(() => {
    window.localStorage.setItem('qa-orbit-sidebar-collapsed', String(isSidebarCollapsed))
  }, [isSidebarCollapsed])

  return (
    <WorkspaceScopeProvider>
      <ProjectScopeProvider>
        <div className="min-h-screen bg-background bg-glow text-foreground notranslate" translate="no">
          <div className="lg:flex">
            <Sidebar collapsed={isSidebarCollapsed} onToggle={() => setIsSidebarCollapsed((current) => !current)} />
            <div className="min-w-0 flex-1">
              <Topbar />
              <main className="px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
                <div className="mx-auto w-full max-w-[1600px]">
                  <Outlet />
                </div>
              </main>
            </div>
          </div>
        </div>
      </ProjectScopeProvider>
    </WorkspaceScopeProvider>
  )
}

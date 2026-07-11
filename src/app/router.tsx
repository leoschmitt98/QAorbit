import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/layouts/app-shell'
import { useAuth } from '@/hooks/use-auth'
import { AutomationBlueprintPage } from '@/pages/automation-blueprint-page'
import { CypressBuilderPage } from '@/pages/cypress-builder-page'
import { DashboardPage } from '@/pages/dashboard-page'
import { LoginPage } from '@/pages/login-page'
import { ProjectsPage } from '@/pages/projects-page'
import { QaRunnerPage } from '@/pages/qa-runner-page'
import { SettingsPage } from '@/pages/settings-page'
import { SmartRecorderPage } from '@/pages/smart-recorder-page'

function ProtectedApp() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return <div className="min-h-screen bg-background bg-glow" />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <AppShell />
}

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/',
    element: <ProtectedApp />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'automation/smart-recorder', element: <SmartRecorderPage /> },
      { path: 'automation/blueprint', element: <AutomationBlueprintPage /> },
      { path: 'automation/automation-builder', element: <CypressBuilderPage /> },
      { path: 'automation/cypress-builder', element: <Navigate to="/automation/automation-builder" replace /> },
      { path: 'automation/qa-runner', element: <QaRunnerPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}

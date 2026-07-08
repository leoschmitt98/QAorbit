import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AppShell } from '@/layouts/app-shell'
import { useAuth } from '@/hooks/use-auth'
import { BugDetailPage } from '@/pages/bug-detail-page'
import {
  LabsCatalogPage,
  LabsEnvironmentsPage,
  LabsHomePage,
  LabsProgressPage,
  LabsToolsPage,
} from '@/pages/labs-pages'
import { BugInvestigationPage } from '@/pages/bug-investigation-page'
import { BugsPage } from '@/pages/bugs-page'
import { CentralAgentsPage } from '@/pages/central-agents-page'
import { CypressBuilderPage } from '@/pages/cypress-builder-page'
import { DashboardPage } from '@/pages/dashboard-page'
import { DatabaseExplorerPage } from '@/pages/database-explorer-page'
import { DatabaseTestsPage } from '@/pages/database-tests-page'
import { AutomationBlueprintPage } from '@/pages/automation-blueprint-page'
import { DemandaDetailPage } from '@/pages/demanda-detail-page'
import { DemandaScenarioPage } from '@/pages/demanda-scenario-page'
import { DemandasPage } from '@/pages/demandas-page'
import { DocumentDetailPage } from '@/pages/document-detail-page'
import { EvidencePage } from '@/pages/evidence-page'
import { ExecutionDetailPage } from '@/pages/execution-detail-page'
import { ExecutionsPage } from '@/pages/executions-page'
import { FlowHistoryPage } from '@/pages/flow-history-page'
import { FunctionalBasePage } from '@/pages/functional-base-page'
import { HistoricalTestDetailPage } from '@/pages/historical-test-detail-page'
import { HistoricalTestsPage } from '@/pages/historical-tests-page'
import { NewAnalysisPage } from '@/pages/new-analysis-page'
import { ProjectDetailPage } from '@/pages/project-detail-page'
import { ProjectsPage } from '@/pages/projects-page'
import { QaRunnerPage } from '@/pages/qa-runner-page'
import { ReportsPage } from '@/pages/reports-page'
import { SecuritySmokePage } from '@/pages/security-smoke-page'
import { SettingsPage } from '@/pages/settings-page'
import { SqlQualityAnalyzerPage } from '@/pages/sql-quality-analyzer-page'
import { SmartRecorderPage } from '@/pages/smart-recorder-page'
import { PerformanceSmokePage } from '@/pages/performance-smoke-page'
import { TestPlanDetailPage } from '@/pages/test-plan-detail-page'
import { TestPlansPage } from '@/pages/test-plans-page'
import { LoginPage } from '@/pages/login-page'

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
      { path: 'labs', element: <LabsHomePage /> },
      { path: 'labs/laboratorios', element: <LabsCatalogPage /> },
      { path: 'labs/ambientes', element: <LabsEnvironmentsPage /> },
      { path: 'labs/ferramentas', element: <LabsToolsPage /> },
      { path: 'labs/progresso', element: <LabsProgressPage /> },
      { path: 'academy', element: <Navigate to="/labs" replace /> },
      { path: 'academy/trilhas', element: <Navigate to="/labs/ferramentas" replace /> },
      { path: 'academy/laboratorios', element: <Navigate to="/labs/laboratorios" replace /> },
      { path: 'academy/ambientes', element: <Navigate to="/labs/ambientes" replace /> },
      { path: 'academy/videoaulas', element: <Navigate to="/labs/ferramentas" replace /> },
      { path: 'academy/progresso', element: <Navigate to="/labs/progresso" replace /> },
      { path: 'agents', element: <CentralAgentsPage /> },
      { path: 'analysis/new', element: <NewAnalysisPage /> },
      { path: 'automation/blueprint', element: <AutomationBlueprintPage /> },
      { path: 'automation/automation-builder', element: <CypressBuilderPage /> },
      { path: 'automation/cypress-builder', element: <CypressBuilderPage /> },
      { path: 'automation/smart-recorder', element: <SmartRecorderPage /> },
      { path: 'automation/qa-runner', element: <QaRunnerPage /> },
      { path: 'database-explorer', element: <DatabaseExplorerPage /> },
      { path: 'database-explorer/:schemaId', element: <DatabaseExplorerPage /> },
      { path: 'database-tests', element: <DatabaseTestsPage /> },
      { path: 'dados-banco/sql-quality-analyzer', element: <SqlQualityAnalyzerPage /> },
      { path: 'technical/performance-smoke', element: <PerformanceSmokePage /> },
      { path: 'technical/security-smoke', element: <SecuritySmokePage /> },
      { path: 'flows/history', element: <FlowHistoryPage /> },
      { path: 'historical-tests', element: <HistoricalTestsPage /> },
      { path: 'historical-tests/:recordId', element: <HistoricalTestDetailPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectDetailPage /> },
      { path: 'demandas', element: <DemandasPage /> },
      { path: 'demandas/:demandaId/tarefas/:tarefaId/cenarios/novo', element: <DemandaScenarioPage /> },
      { path: 'demandas/:demandaId/tarefas/:tarefaId/cenarios/:cenarioId', element: <DemandaScenarioPage /> },
      { path: 'demandas/:demandaId', element: <DemandaDetailPage /> },
      { path: 'functional-base', element: <FunctionalBasePage /> },
      { path: 'functional-base/:documentId', element: <DocumentDetailPage /> },
      { path: 'test-plans', element: <TestPlansPage /> },
      { path: 'test-plans/:testPlanId', element: <TestPlanDetailPage /> },
      { path: 'bugs', element: <BugsPage /> },
      { path: 'bugs/investigation', element: <BugInvestigationPage /> },
      { path: 'bugs/new', element: <BugDetailPage /> },
      { path: 'bugs/:bugId', element: <BugDetailPage /> },
      { path: 'executions', element: <ExecutionsPage /> },
      { path: 'executions/:executionId', element: <ExecutionDetailPage /> },
      { path: 'evidences', element: <EvidencePage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}

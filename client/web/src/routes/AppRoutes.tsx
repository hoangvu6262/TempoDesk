import type { ReactNode } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router'
import { AuthenticatedAppShell } from '../app/AuthenticatedAppShell'
import { HealthStatus } from '../app/HealthStatus'
import { UiKitPage } from '../app/UiKitPage'
import { readClientConfig } from '../config/env'
import { ForgotPasswordPage } from '../features/auth/pages/ForgotPasswordPage'
import { GoogleCallbackPage } from '../features/auth/pages/GoogleCallbackPage'
import { LoginPage } from '../features/auth/pages/LoginPage'
import { RegisterPage } from '../features/auth/pages/RegisterPage'
import { ResetPasswordPage } from '../features/auth/pages/ResetPasswordPage'
import { VerifyEmailPage } from '../features/auth/pages/VerifyEmailPage'
import { ProjectDetailsPage } from '../features/projects/pages/ProjectDetailsPage'
import { ProjectListPage } from '../features/projects/pages/ProjectListPage'
import { ProjectTemplatesPage } from '../features/projects/pages/ProjectTemplatesPage'
import { ProjectWorkPage } from '../features/projects/pages/ProjectWorkPage'
import { ProjectBacklogPage } from '../features/projects/pages/ProjectBacklogPage'
import { SessionManagementPage } from '../features/sessions/SessionManagementPage'
import { ProjectTasksPage } from '../features/tasks/pages/ProjectTasksPage'
import { MyWorkPage } from '../features/tasks/pages/MyWorkPage'
import { TaskDetailsPanel } from '../features/tasks/components/TaskDetailsPanel'
import {
  TaskCreatePanel,
  TaskEditPanel,
} from '../features/tasks/components/TaskCreatePanel'
import { CreateWorkspacePage } from '../features/workspaces/pages/CreateWorkspacePage'
import { AcceptInvitationPage } from '../features/workspaces/pages/AcceptInvitationPage'
import { WorkspaceMembersPage } from '../features/workspaces/pages/WorkspaceMembersPage'
import { WorkspaceEntryPage } from '../features/workspaces/routes/WorkspaceEntryPage'
import { WorkspaceRoute } from '../features/workspaces/routes/WorkspaceRoute'
import { WorkspaceProvider } from '../features/workspaces/state/WorkspaceProvider'
import { ProtectedRoute } from './ProtectedRoute'

function Landing() {
  let config
  try {
    config = readClientConfig(import.meta.env)
  } catch {
    return (
      <section role="alert">
        <h1>Application configuration is invalid</h1>
        <p>
          Check VITE_API_BASE_URL and VITE_SIGNALR_BASE_URL, then restart the
          application.
        </p>
      </section>
    )
  }
  return (
    <>
      <div className="td-landing__eyebrow">
        DEVELOPMENT WORKSPACE · SPRINT 0
      </div>
      <h1 className="td-landing__title">
        A solid foundation.
        <br />
        <span>Ready for a new rhythm of work.</span>
      </h1>
      <p className="td-landing__intro">
        TempoDesk brings tasks, time, and teams together in one workspace. This
        page verifies the environment before development begins.
      </p>
      <section className="td-landing__panel" aria-labelledby="health-heading">
        <div className="td-landing__panel-heading">
          <h2 id="health-heading">System status</h2>
          <span className="td-landing__tag">DEVELOPMENT ENVIRONMENT</span>
        </div>
        <HealthStatus baseUrl={config.apiBaseUrl} />
      </section>
      <section
        className="td-landing__build-info"
        aria-labelledby="build-heading"
      >
        <h2 id="build-heading">Build information</h2>
        <dl>
          <div>
            <dt>Application</dt>
            <dd>TempoDesk Web · 0.0.0</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>{import.meta.env.MODE}</dd>
          </div>
          <div>
            <dt>Platform</dt>
            <dd>React 19 · TypeScript · Vite</dd>
          </div>
        </dl>
      </section>
    </>
  )
}

function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="td-app-shell">
      <a className="td-skip-link" href="#main">
        Skip to content
      </a>
      <header className="td-app-shell__header">
        <Link className="td-brand" to="/" aria-label="TempoDesk home">
          <span className="td-brand__mark" aria-hidden="true">
            T
          </span>
          TempoDesk
        </Link>
        <span className="td-app-shell__header-note">Developer workspace</span>
      </header>
      <main className="td-app-shell__main" id="main">
        {children}
      </main>
      <footer className="td-app-shell__footer">
        <span>TempoDesk</span>
        <span>Foundation · Sprint 0</span>
      </footer>
    </div>
  )
}

function NotFound() {
  return (
    <section className="td-not-found">
      <div className="td-not-found__eyebrow">404</div>
      <h1 className="td-not-found__title">Page not found</h1>
      <p className="td-not-found__description">
        This page does not exist in TempoDesk.
      </p>
      <Link to="/">Back to home →</Link>
    </section>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      {import.meta.env.DEV && <Route path="/ui-kit" element={<UiKitPage />} />}
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
      <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
      <Route
        element={
          <ProtectedRoute>
            <WorkspaceProvider />
          </ProtectedRoute>
        }
      >
        <Route path="/app" element={<AuthenticatedAppShell />}>
          <Route index element={<WorkspaceEntryPage />} />
          <Route path="my-work" element={<MyWorkPage />} />
          <Route path="workspaces/new" element={<CreateWorkspacePage />} />
          <Route path="workspaces/:workspaceId" element={<WorkspaceRoute />}>
            <Route index element={<Navigate to="projects" replace />} />
            <Route path="members" element={<WorkspaceMembersPage />} />
            <Route
              path="project-templates"
              element={<ProjectTemplatesPage />}
            />
            <Route path="projects">
              <Route index element={<ProjectListPage />} />
              <Route path=":projectId" element={<ProjectDetailsPage />}>
                <Route index element={<ProjectWorkPage view="summary" />} />
                <Route path="backlog" element={<ProjectBacklogPage />} />
                <Route
                  path="calendar"
                  element={<ProjectWorkPage view="calendar" />}
                />
                <Route
                  path="timeline"
                  element={<ProjectWorkPage view="timeline" />}
                />
                <Route path="tasks" element={<ProjectTasksPage />}>
                  <Route index />
                  <Route path="new" element={<TaskCreatePanel />} />
                  <Route path=":taskId" element={<TaskDetailsPanel />} />
                  <Route path=":taskId/edit" element={<TaskEditPanel />} />
                </Route>
              </Route>
            </Route>
          </Route>
          <Route path="account/sessions" element={<SessionManagementPage />} />
        </Route>
      </Route>
      <Route
        path="/"
        element={
          <AppShell>
            <Landing />
          </AppShell>
        }
      />
      <Route
        path="*"
        element={
          <AppShell>
            <NotFound />
          </AppShell>
        }
      />
    </Routes>
  )
}

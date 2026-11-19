import {
  IconBell,
  IconBuildingPlus,
  IconDevices,
  IconFolder,
  IconHelpCircle,
  IconLayoutDashboard,
  IconMoon,
  IconSettings,
  IconSun,
  IconUsers,
} from '@tabler/icons-react'
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router'
import { WorkspaceSwitcher } from '../features/workspaces/components/WorkspaceSwitcher'
import { useWorkspaces } from '../features/workspaces/state/WorkspaceContext'
import { IconButton, useTheme } from '../ui'
import './AuthenticatedAppShell.scss'

export function AuthenticatedAppShell() {
  const navigate = useNavigate()
  const { resolvedTheme, setPreference } = useTheme()
  const workspaceMatch = useMatch('/app/workspaces/:workspaceId/*')
  const { state, lastSelectedWorkspaceId, refreshWorkspaces, selectWorkspace } =
    useWorkspaces()
  const routeWorkspaceId = workspaceMatch?.params.workspaceId
  const selectedWorkspaceId =
    routeWorkspaceId ??
    (state.workspaces.some(
      (workspace) => workspace.id === lastSelectedWorkspaceId,
    )
      ? (lastSelectedWorkspaceId ?? '')
      : '')
  const selectedWorkspace = state.workspaces.find(
    (workspace) => workspace.id === selectedWorkspaceId,
  )

  function handleWorkspaceSelect(workspaceId: string) {
    selectWorkspace(workspaceId)
    navigate(`/app/workspaces/${encodeURIComponent(workspaceId)}`)
  }

  return (
    <div className="td-workspace-shell">
      <a className="td-skip-link" href="#main">
        Skip to content
      </a>
      <header className="td-workspace-shell__header">
        <Link className="td-brand" to="/app" aria-label="TempoDesk app home">
          <span className="td-brand__mark" aria-hidden="true">
            T
          </span>
          TempoDesk
        </Link>

        <div className="td-workspace-shell__header-actions">
          <IconButton
            size="small"
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
            onClick={() =>
              setPreference(resolvedTheme === 'dark' ? 'light' : 'dark')
            }
          >
            {resolvedTheme === 'dark' ? <IconSun /> : <IconMoon />}
          </IconButton>
          <span title="Notifications — not available yet">
            <IconButton
              size="small"
              aria-label="Notifications — not available yet"
              disabled
            >
              <IconBell />
            </IconButton>
          </span>
          <span title="Help — not available yet">
            <IconButton
              size="small"
              aria-label="Help — not available yet"
              disabled
            >
              <IconHelpCircle />
            </IconButton>
          </span>
          <NavLink
            className="td-workspace-shell__header-link"
            to="/app/account/sessions"
            aria-label="Settings"
            title="Settings"
          >
            <IconSettings />
          </NavLink>
          <NavLink
            className="td-workspace-shell__avatar"
            to="/app/account/sessions"
            aria-label="Account"
            title="Account"
          >
            A
          </NavLink>
        </div>
      </header>

      <aside className="td-workspace-shell__sidebar">
        <WorkspaceSwitcher
          workspaces={state.workspaces}
          selectedWorkspaceId={selectedWorkspaceId}
          loading={state.status === 'loading'}
          error={state.status === 'error' ? state.message : undefined}
          onSelect={handleWorkspaceSelect}
          onRetry={() => void refreshWorkspaces().catch(() => undefined)}
        />

        <nav className="td-workspace-shell__nav" aria-label="Workspace">
          {selectedWorkspace && (
            <>
              <NavLink
                to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}`}
                end
              >
                <IconLayoutDashboard />
                <span>Overview</span>
              </NavLink>
              <NavLink
                to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}/projects`}
              >
                <IconFolder />
                <span>Projects</span>
              </NavLink>
              <NavLink
                to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}/members`}
              >
                <IconUsers />
                <span>Members</span>
              </NavLink>
            </>
          )}
          <NavLink to="/app/workspaces/new">
            <IconBuildingPlus />
            <span>Create Team Workspace</span>
          </NavLink>
        </nav>

        <nav
          className="td-workspace-shell__nav td-workspace-shell__nav--account"
          aria-label="Account"
        >
          <span className="td-workspace-shell__nav-label">Account</span>
          <NavLink to="/app/account/sessions">
            <IconDevices />
            <span>Device sessions</span>
          </NavLink>
        </nav>
      </aside>

      <div className="td-workspace-shell__body">
        <main className="td-workspace-shell__main" id="main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

import {
  IconBell,
  IconBuildingPlus,
  IconDevices,
  IconFolder,
  IconHelpCircle,
  IconLayoutDashboard,
  IconMenu2,
  IconMoon,
  IconSettings,
  IconSun,
  IconUsers,
  IconX,
} from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useMatch, useNavigate } from 'react-router'
import { WorkspaceSwitcher } from '../features/workspaces/components/WorkspaceSwitcher'
import { useWorkspaces } from '../features/workspaces/state/WorkspaceContext'
import { IconButton, useTheme } from '../ui'
import './AuthenticatedAppShell.scss'

export function AuthenticatedAppShell() {
  const navigate = useNavigate()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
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
    setMobileNavOpen(false)
    navigate(`/app/workspaces/${encodeURIComponent(workspaceId)}`)
  }

  useEffect(() => {
    if (!mobileNavOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileNavOpen(false)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [mobileNavOpen])

  function closeMobileNav() {
    setMobileNavOpen(false)
  }

  return (
    <div className="td-workspace-shell">
      <a className="td-skip-link" href="#main">
        Skip to content
      </a>
      <header className="td-workspace-shell__header">
        <div className="td-workspace-shell__header-start">
          <IconButton
            className="td-workspace-shell__menu-button"
            size="small"
            aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
            aria-controls="workspace-sidebar"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? <IconX /> : <IconMenu2 />}
          </IconButton>
          <Link
            className="td-brand"
            to="/app"
            aria-label="TempoDesk app home"
            onClick={closeMobileNav}
          >
            <span className="td-brand__mark" aria-hidden="true">
              T
            </span>
            TempoDesk
          </Link>
        </div>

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
            onClick={closeMobileNav}
          >
            <IconSettings />
          </NavLink>
          <NavLink
            className="td-workspace-shell__avatar"
            to="/app/account/sessions"
            aria-label="Account"
            title="Account"
            onClick={closeMobileNav}
          >
            A
          </NavLink>
        </div>
      </header>

      {mobileNavOpen && (
        <button
          className="td-workspace-shell__backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={closeMobileNav}
        />
      )}

      <aside
        id="workspace-sidebar"
        className={`td-workspace-shell__sidebar${mobileNavOpen ? ' td-workspace-shell__sidebar--open' : ''}`}
      >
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
                onClick={closeMobileNav}
              >
                <IconLayoutDashboard />
                <span>Overview</span>
              </NavLink>
              <NavLink
                to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}/projects`}
                onClick={closeMobileNav}
              >
                <IconFolder />
                <span>Projects</span>
              </NavLink>
              <NavLink
                to={`/app/workspaces/${encodeURIComponent(selectedWorkspace.id)}/members`}
                onClick={closeMobileNav}
              >
                <IconUsers />
                <span>Members</span>
              </NavLink>
            </>
          )}
          <NavLink to="/app/workspaces/new" onClick={closeMobileNav}>
            <IconBuildingPlus />
            <span>Create Team Workspace</span>
          </NavLink>
        </nav>

        <nav
          className="td-workspace-shell__nav td-workspace-shell__nav--account"
          aria-label="Account"
        >
          <span className="td-workspace-shell__nav-label">Account</span>
          <NavLink to="/app/account/sessions" onClick={closeMobileNav}>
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

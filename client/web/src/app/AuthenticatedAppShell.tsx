import { Menu } from '@base-ui/react/menu'
import {
  IconBell,
  IconDevices,
  IconHelpCircle,
  IconMenu2,
  IconSettings,
  IconUser,
  IconX,
} from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useMatch } from 'react-router'
import { useAuth } from '../features/auth/state/AuthContext'
import { resolveWorkspaceReference } from '../features/workspaces/routes/workspace-reference'
import { IconButton } from '../ui'
import { AppearancePopover } from './AppearancePopover'
import { WorkspaceSidebar } from './WorkspaceSidebar'
import './AuthenticatedAppShell.scss'

export function AuthenticatedAppShell() {
  const { accountInitial } = useAuth()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const workspaceMatch = useMatch('/app/workspaces/:workspaceId/*')

  useEffect(() => {
    if (!mobileNavOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (
        event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="menu"]')
      )
        return
      setMobileNavOpen(false)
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
          <AppearancePopover />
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
          <Menu.Root modal={false}>
            <Menu.Trigger
              className="td-workspace-shell__avatar"
              aria-label="Account"
              title="Account"
            >
              {accountInitial || <IconUser aria-hidden="true" size={16} />}
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                align="end"
                sideOffset={8}
                className="td-workspace-shell__account-positioner"
              >
                <Menu.Popup
                  aria-label="Account"
                  className="td-workspace-shell__account-menu"
                >
                  <Menu.LinkItem
                    className="td-workspace-shell__account-item"
                    closeOnClick
                    render={
                      <Link
                        to="/app/account/sessions"
                        onClick={closeMobileNav}
                      />
                    }
                  >
                    <IconDevices aria-hidden="true" />
                    Device sessions
                  </Menu.LinkItem>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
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

      <WorkspaceSidebar
        isMobileOpen={mobileNavOpen}
        onNavigate={closeMobileNav}
        routeWorkspaceId={resolveWorkspaceReference(
          workspaceMatch?.params.workspaceId,
        )}
      />

      <div className="td-workspace-shell__body">
        <main className="td-workspace-shell__main" id="main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

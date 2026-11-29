import { Dialog } from '@base-ui/react/dialog'
import { Popover } from '@base-ui/react/popover'
import {
  IconBuilding,
  IconChecklist,
  IconChevronDown,
  IconDevices,
  IconDots,
  IconFolder,
  IconPlus,
  IconSettings2,
  IconUser,
  IconUsers,
  IconX,
} from '@tabler/icons-react'
import { useState } from 'react'
import { Link, NavLink, useMatch, useNavigate } from 'react-router'
import { CreateWorkspaceForm } from '../features/workspaces/pages/CreateWorkspacePage'
import { useWorkspaces } from '../features/workspaces/state/WorkspaceContext'
import { Button, Checkbox, IconButton, Skeleton } from '../ui'
import {
  readHiddenShortcuts,
  SIDEBAR_SHORTCUT_IDS,
  type SidebarShortcutId,
} from './sidebar-preferences'

const SHORTCUTS = {
  'my-work': { label: 'My Work', icon: IconChecklist },
  projects: { label: 'Projects', icon: IconFolder },
  members: { label: 'Members', icon: IconUsers },
  sessions: { label: 'Device sessions', icon: IconDevices },
} satisfies Record<
  SidebarShortcutId,
  { label: string; icon: typeof IconFolder }
>

type WorkspaceSidebarProps = {
  isMobileOpen: boolean
  onNavigate: () => void
  routeWorkspaceId?: string
}

function workspacePath(workspaceId: string) {
  return `/app/workspaces/${encodeURIComponent(workspaceId)}`
}

export function WorkspaceSidebar(props: WorkspaceSidebarProps) {
  const { state } = useWorkspaces()
  const personalId = state.workspaces.find(
    ({ type }) => type === 'personal',
  )?.id
  const preferenceKey = personalId
    ? `tempodesk.sidebar.hidden.${personalId}`
    : undefined
  return (
    <WorkspaceSidebarContent
      key={preferenceKey}
      {...props}
      preferenceKey={preferenceKey}
    />
  )
}

function WorkspaceSidebarContent({
  isMobileOpen,
  onNavigate,
  routeWorkspaceId,
  preferenceKey,
}: WorkspaceSidebarProps & { preferenceKey?: string }) {
  const navigate = useNavigate()
  const workspaceMatch = useMatch('/app/workspaces/:workspaceId/*')
  const currentReference =
    workspaceMatch?.params.workspaceId ?? routeWorkspaceId
  const { state, lastSelectedWorkspaceId, refreshWorkspaces } = useWorkspaces()
  const currentWorkspace =
    state.workspaces.find(
      ({ id }) => id === (routeWorkspaceId ?? lastSelectedWorkspaceId),
    ) ??
    state.workspaces.find(({ type }) => type === 'personal') ??
    state.workspaces[0]
  const currentPath = currentWorkspace
    ? workspacePath(
        currentWorkspace.id === routeWorkspaceId
          ? (currentReference ?? currentWorkspace.id)
          : currentWorkspace.id,
      )
    : undefined
  const [hidden, setHidden] = useState<SidebarShortcutId[]>(() => {
    try {
      return preferenceKey
        ? readHiddenShortcuts(localStorage.getItem(preferenceKey))
        : []
    } catch {
      return []
    }
  })
  const [draft, setDraft] = useState<SidebarShortcutId[] | null>(null)
  const [isMoreOpen, setMoreOpen] = useState(false)
  const [isCreateOpen, setCreateOpen] = useState(false)
  const [isCreating, setCreating] = useState(false)
  const availableShortcuts = SIDEBAR_SHORTCUT_IDS.filter(
    (id) => id === 'my-work' || id === 'sessions' || currentPath,
  )
  const hiddenShortcuts = availableShortcuts.filter((id) => hidden.includes(id))

  function savePreferences() {
    if (draft === null) return
    setHidden(draft)
    setDraft(null)
    if (!preferenceKey) return
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(draft))
    } catch {
      // The new selection still works for the current session.
    }
  }

  function renderShortcut(id: SidebarShortcutId) {
    const { icon: Icon, label } = SHORTCUTS[id]
    const ShortcutLink = id === 'projects' || id === 'members' ? Link : NavLink
    const to = {
      'my-work': '/app/my-work',
      projects: currentPath && `${currentPath}/projects`,
      members: currentPath && `${currentPath}/members`,
      sessions: '/app/account/sessions',
    }[id]
    if (!to) return null
    return (
      <ShortcutLink
        key={id}
        to={to}
        onClick={() => {
          onNavigate()
          setMoreOpen(false)
        }}
      >
        <Icon aria-hidden="true" />
        <span>{label}</span>
      </ShortcutLink>
    )
  }

  return (
    <aside
      id="workspace-sidebar"
      className={`td-workspace-shell__sidebar${isMobileOpen ? ' td-workspace-shell__sidebar--open' : ''}`}
    >
      <nav className="td-workspace-shell__nav" aria-label="Main navigation">
        {availableShortcuts
          .filter((id) => !hidden.includes(id))
          .map(renderShortcut)}
        {hiddenShortcuts.length > 0 && (
          <Popover.Root open={isMoreOpen} onOpenChange={setMoreOpen}>
            <Popover.Trigger className="td-workspace-shell__nav-button">
              <IconDots aria-hidden="true" /> More
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner
                side="right"
                align="start"
                sideOffset={8}
                className="td-workspace-shell__more-positioner"
              >
                <Popover.Popup className="td-workspace-shell__more">
                  <Popover.Title className="td-visually-hidden">
                    More navigation
                  </Popover.Title>
                  <div className="td-workspace-shell__nav">
                    {hiddenShortcuts.map(renderShortcut)}
                  </div>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        )}
      </nav>

      <nav
        className="td-workspace-shell__nav"
        aria-labelledby="sidebar-workspaces-heading"
      >
        <div className="td-workspace-shell__group-heading">
          <h2 id="sidebar-workspaces-heading">Workspaces</h2>
          <Dialog.Root
            open={isCreateOpen}
            onOpenChange={(open) => {
              if (!isCreating) setCreateOpen(open)
            }}
          >
            <Dialog.Trigger
              render={
                <IconButton
                  size="small"
                  className="td-workspace-shell__add-workspace"
                  aria-label="Create team workspace"
                  title="Create team workspace"
                />
              }
            >
              <IconPlus />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="td-sidebar-dialog__backdrop" />
              <Dialog.Viewport className="td-sidebar-dialog__viewport">
                <Dialog.Popup className="td-sidebar-dialog">
                  <header className="td-sidebar-dialog__header">
                    <Dialog.Title>Create a workspace</Dialog.Title>
                    <Dialog.Close
                      render={
                        <IconButton
                          size="small"
                          aria-label="Close create workspace"
                          disabled={isCreating}
                        />
                      }
                    >
                      <IconX />
                    </Dialog.Close>
                  </header>
                  <Dialog.Description>
                    Create a shared space for your team. You will become its
                    Owner.
                  </Dialog.Description>
                  <CreateWorkspaceForm
                    onSubmittingChange={setCreating}
                    onCreated={(workspaceId) => {
                      setCreateOpen(false)
                      onNavigate()
                      navigate(workspacePath(workspaceId))
                    }}
                    cancel={
                      <Dialog.Close
                        render={
                          <Button variant="secondary" disabled={isCreating} />
                        }
                      >
                        Cancel
                      </Dialog.Close>
                    }
                  />
                </Dialog.Popup>
              </Dialog.Viewport>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
        {state.status === 'loading' && (
          <Skeleton label="Loading workspaces" layout="line" />
        )}
        {state.status === 'error' && (
          <div className="td-workspace-shell__workspace-message">
            <span role="status">{state.message}</span>
            <Button
              size="small"
              variant="secondary"
              onClick={() => void refreshWorkspaces().catch(() => undefined)}
            >
              Try again
            </Button>
          </div>
        )}
        {state.status === 'ready' && state.workspaces.length === 0 && (
          <p className="td-workspace-shell__workspace-message">
            No workspaces available
          </p>
        )}
        {state.workspaces.map((workspace) => {
          const isCurrentWorkspace = workspace.id === routeWorkspaceId
          const path = workspacePath(
            isCurrentWorkspace
              ? (currentReference ?? workspace.id)
              : workspace.id,
          )
          const Icon = workspace.type === 'personal' ? IconUser : IconBuilding
          return (
            <div className="td-workspace-shell__workspace" key={workspace.id}>
              <Link
                className={
                  isCurrentWorkspace
                    ? 'td-workspace-shell__workspace-link--with-options'
                    : undefined
                }
                to={`${path}/projects`}
                onClick={onNavigate}
              >
                <Icon aria-hidden="true" />
                <span>{workspace.name}</span>
              </Link>
              {isCurrentWorkspace && (
                <details className="td-workspace-shell__workspace-options" open>
                  <summary aria-label={`More options for ${workspace.name}`}>
                    <IconChevronDown aria-hidden="true" />
                  </summary>
                  <NavLink to={`${path}/projects`} onClick={onNavigate}>
                    <IconFolder aria-hidden="true" /> Projects
                  </NavLink>
                  <NavLink to={`${path}/members`} onClick={onNavigate}>
                    <IconUsers aria-hidden="true" /> Members
                  </NavLink>
                </details>
              )}
            </div>
          )
        })}
      </nav>

      <Dialog.Root
        open={draft !== null}
        onOpenChange={(isOpen) => setDraft(isOpen ? [...hidden] : null)}
      >
        <Dialog.Trigger className="td-workspace-shell__nav-button td-workspace-shell__customize">
          <IconSettings2 aria-hidden="true" /> Customize sidebar
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="td-sidebar-dialog__backdrop" />
          <Dialog.Viewport className="td-sidebar-dialog__viewport">
            <Dialog.Popup className="td-sidebar-dialog" aria-modal="true">
              <header className="td-sidebar-dialog__header">
                <Dialog.Title>Customize your sidebar</Dialog.Title>
                <Dialog.Close
                  render={
                    <IconButton
                      size="small"
                      aria-label="Close sidebar settings"
                    />
                  }
                >
                  <IconX />
                </Dialog.Close>
              </header>
              <Dialog.Description>
                Choose which shortcuts to show. Hidden shortcuts are available
                under More.
              </Dialog.Description>
              <fieldset className="td-sidebar-dialog__options">
                <legend>Navigation shortcuts</legend>
                {SIDEBAR_SHORTCUT_IDS.map((id) => (
                  <Checkbox
                    key={id}
                    label={SHORTCUTS[id].label}
                    checked={!draft?.includes(id)}
                    onCheckedChange={(isVisible) => {
                      setDraft((current) => {
                        if (current === null) return null
                        return isVisible
                          ? current.filter((item) => item !== id)
                          : [...current, id]
                      })
                    }}
                  />
                ))}
              </fieldset>
              <footer className="td-sidebar-dialog__actions">
                <Dialog.Close
                  render={<Button variant="secondary" size="small" />}
                >
                  Cancel
                </Dialog.Close>
                <Button size="small" onClick={savePreferences}>
                  Save changes
                </Button>
              </footer>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </aside>
  )
}

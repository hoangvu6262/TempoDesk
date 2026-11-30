import { useAppToast } from '../../../app/useAppToast'
import { Dialog } from '@base-ui/react/dialog'
import { IconChevronDown, IconPlus } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { projectSprintApi, type Sprint } from '../../../api/project-sprint-api'
import {
  projectTaskStatusApi,
  type ProjectTaskStatus,
} from '../../../api/project-task-status-api'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Skeleton } from '../../../ui'
import { ContextualTaskCreatePanel } from '../../tasks/components/TaskCreatePanel'
import { TaskBoardToolbar } from '../../tasks/components/TaskBoardToolbar'
import { TaskTypeIcon } from '../../tasks/components/TaskIdentity'
import { TaskAssigneeAvatars } from '../../tasks/components/TaskPerson'
import { TaskPriorityLabel } from '../../tasks/components/TaskPriority'
import {
  useProjectTaskRoute,
  type ProjectTaskRouteContext,
} from '../../tasks/routes/task-route-context'
import { TaskPreview } from '../../tasks/components/TaskPreview'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'
import { formatTaskDate } from '../../tasks/task-display'
import { EMPTY_BOARD_VIEW, matchesBoardView } from '../../tasks/task-board-view'
import { canManageTasks } from '../../tasks/task-permissions'
import { canManageProjects } from '../project-permissions'
import { BacklogTaskActionDialog } from '../components/BacklogTaskActionDialog'
import {
  BacklogTaskActions,
  type BacklogTaskAction,
} from '../components/BacklogTaskActions'
import { Completion, History, SprintForm } from '../components/SprintDialogs'
import { sprintRequestError } from '../sprint-errors'
import '../../tasks/pages/TaskPages.scss'
import './ProjectBacklogPage.scss'

type Panel =
  | { kind: 'create' }
  | { kind: 'edit' | 'complete' | 'history' | 'delete'; id: string }
  | { kind: 'task'; sprintId?: string }

export function ProjectBacklogPage() {
  const context = useProjectTaskRoute()
  return (
    <ProjectBacklog
      key={`${context.workspace.id}/${context.project.id}`}
      {...context}
    />
  )
}

function ProjectBacklog({ workspace, project }: ProjectTaskRouteContext) {
  const notify = useAppToast()
  const { client } = useApiRuntime()
  const taskApi = useMemo(() => createTaskApi(client), [client])
  const api = useMemo(
    () => projectSprintApi(client, workspace.id, project.id),
    [client, workspace.id, project.id],
  )
  const [loaded, setLoaded] = useState<{
    tasks: WorkTask[]
    sprints: Sprint[]
    statuses: ProjectTaskStatus[]
    revision: number
  }>()
  const [revision, setRevision] = useState(0)
  const [loadError, setLoadError] = useState<{
    revision: number
    message: string
  }>()
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const [taskAction, setTaskAction] = useState<{
    kind: BacklogTaskAction
    taskId: string
    trigger: HTMLElement
  }>()
  const [view, setView] = useState(EMPTY_BOARD_VIEW)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const refresh = () => setRevision((value) => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([
      taskApi.listTasks(workspace.id, project.id, controller.signal),
      api.list(controller.signal),
      projectTaskStatusApi(client, workspace.id, project.id).list(),
    ])
      .then(([tasks, sprints, statuses]) => {
        if (!controller.signal.aborted)
          setLoaded({ tasks, sprints, statuses, revision })
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError({
            revision,
            message: sprintRequestError(
              reason,
              'Could not load project backlog.',
            ),
          })
        }
      })
    return () => controller.abort()
  }, [api, client, project.id, revision, taskApi, workspace.id])

  const currentError =
    loadError?.revision === revision ? loadError.message : undefined
  const refreshing = loaded?.revision !== revision
  const disabled = busy || refreshing
  const canAllocate = canManageTasks(workspace.role)
  const canManage = canManageProjects(workspace.role)

  function open(next?: Panel) {
    setPanel(next)
  }

  async function save(
    action: () => Promise<unknown>,
    success: string,
    onSuccess?: () => void,
  ) {
    if (disabled) return
    setBusy(true)
    try {
      await action()
      notify(success, 'success')
      setPanel(undefined)
      onSuccess?.()
      refresh()
    } catch (reason: unknown) {
      notify(
        sprintRequestError(
          reason,
          'Could not save your changes. Please try again.',
        ),
        reason instanceof ApiError && reason.status === 409
          ? 'warning'
          : 'error',
      )
      if (reason instanceof ApiError && reason.status === 409) refresh()
    } finally {
      setBusy(false)
    }
  }

  async function copy(value: string, kind: 'link' | 'key') {
    try {
      await navigator.clipboard.writeText(value)
      notify(kind === 'link' ? 'Link copied.' : 'Key copied.', 'success')
    } catch {
      notify(
        kind === 'link' ? 'Could not copy link.' : 'Could not copy key.',
        'error',
      )
    }
  }

  const loadNotice = currentError ? (
    <Alert variant="error" role="alert">
      <p>{currentError}</p>
      <Button variant="secondary" onClick={refresh}>
        Reload backlog
      </Button>
    </Alert>
  ) : refreshing ? (
    <Skeleton label="Loading backlog" layout={loaded ? 'line' : 'backlog'} />
  ) : null
  if (!loaded) return loadNotice

  const { tasks, sprints, statuses } = loaded
  const actionTask =
    taskAction && tasks.find(({ id }) => id === taskAction.taskId)
  function savePreviewTask(task: WorkTask) {
    if (task.workspaceId !== workspace.id || task.projectId !== project.id)
      return false
    setLoaded(
      (current) =>
        current && {
          ...current,
          tasks: current.tasks.some(({ id }) => id === task.id)
            ? current.tasks.map((item) => (item.id === task.id ? task : item))
            : [...current.tasks, task],
        },
    )
    return true
  }
  const active = sprints.find((sprint) => sprint.status === 'active')
  const drafts = sprints.filter((sprint) => sprint.status === 'draft')
  const finished = sprints.filter((sprint) => sprint.status === 'completed')
  const openSprints = active ? [active, ...drafts] : drafts
  const itemsBySprint = new Map<string | null, WorkTask[]>()
  for (const task of tasks) {
    const group = itemsBySprint.get(task.sprintId)
    if (group) group.push(task)
    else itemsBySprint.set(task.sprintId, [task])
  }
  const selected =
    panel && 'id' in panel
      ? sprints.find(({ id }) => id === panel.id)
      : undefined
  const title =
    panel?.kind === 'task'
      ? 'New task'
      : panel?.kind === 'create'
        ? 'Create sprint'
        : panel?.kind === 'edit'
          ? 'Edit sprint'
          : panel?.kind === 'delete'
            ? 'Delete sprint'
            : panel?.kind === 'complete'
              ? 'Complete sprint'
              : selected?.name

  return (
    <div className="td-backlog">
      <div className="td-backlog__header td-backlog__toolbar">
        <TaskBoardToolbar
          surface="backlog"
          tasks={tasks}
          statuses={statuses}
          view={view}
          onChange={setView}
        />
        {canManage && (
          <Button
            size="small"
            startIcon={<IconPlus />}
            disabled={disabled}
            onClick={() => open({ kind: 'create' })}
          >
            Create sprint
          </Button>
        )}
      </div>
      {!panel && loadNotice}
      {!panel && busy && <p role="status">Saving changes…</p>}
      {[...openSprints, null].map((sprint) => {
        const items = itemsBySprint.get(sprint?.id ?? null) ?? []
        const visible = items.filter((task) => matchesBoardView(task, view))
        const counts = { todo: 0, in_progress: 0, done: 0 }
        for (const task of items) counts[task.status.category]++
        const group = sprint?.id ?? 'backlog'
        const expanded = !collapsed.has(group)
        const name = sprint?.name ?? 'Backlog'
        const destinations = [
          ...(sprint ? [{ id: null, label: 'Backlog' }] : []),
          ...openSprints
            .filter(({ id }) => id !== sprint?.id)
            .map(({ id, name }) => ({ id, label: name })),
        ]
        return (
          <section
            key={group}
            className="td-backlog__section"
            data-active={sprint?.status === 'active'}
            aria-label={name}
          >
            <div className="td-backlog__header">
              <div className="td-backlog__group-title">
                <button
                  type="button"
                  className="td-backlog__toggle"
                  aria-label={`Toggle ${name}`}
                  aria-expanded={expanded}
                  aria-controls={`backlog-group-${group}`}
                  onClick={() =>
                    setCollapsed((current) => {
                      const next = new Set(current)
                      if (next.has(group)) next.delete(group)
                      else next.add(group)
                      return next
                    })
                  }
                >
                  <IconChevronDown aria-hidden="true" />
                </button>
                <h3>{name}</h3>
                {sprint?.status === 'active' && (
                  <span className="td-backlog__active">Active</span>
                )}
                {(sprint?.startDate || sprint?.endDate) && (
                  <span className="td-backlog__meta">
                    {sprint.startDate && formatTaskDate(sprint.startDate)}
                    {sprint.startDate && sprint.endDate && ' – '}
                    {sprint.endDate && formatTaskDate(sprint.endDate)}
                  </span>
                )}
                <span className="td-backlog__meta">
                  {visible.length === items.length
                    ? items.length
                    : `${visible.length} of ${items.length}`}{' '}
                  work {items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="td-backlog__actions">
                <div
                  className="td-backlog__counts"
                  role="group"
                  aria-label="Work items by status"
                >
                  <span
                    data-category="todo"
                    aria-label={`${counts.todo} to do`}
                  >
                    {counts.todo}
                  </span>
                  <span
                    data-category="in_progress"
                    aria-label={`${counts.in_progress} in progress`}
                  >
                    {counts.in_progress}
                  </span>
                  <span data-category="done" aria-label={`${counts.done} done`}>
                    {counts.done}
                  </span>
                </div>
                {canManage && sprint?.status === 'draft' && (
                  <>
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() => open({ kind: 'edit', id: sprint.id })}
                    >
                      Edit sprint
                    </Button>
                    <Button
                      size="small"
                      disabled={disabled || Boolean(active)}
                      onClick={() =>
                        void save(() => api.start(sprint), 'Sprint started.')
                      }
                    >
                      Start sprint
                    </Button>
                    {items.length === 0 && (
                      <Button
                        size="small"
                        variant="ghost"
                        disabled={disabled}
                        onClick={() => open({ kind: 'delete', id: sprint.id })}
                      >
                        Delete sprint
                      </Button>
                    )}
                  </>
                )}
                {canManage && sprint?.status === 'active' && (
                  <Button
                    size="small"
                    disabled={disabled}
                    onClick={() => open({ kind: 'complete', id: sprint.id })}
                  >
                    Complete sprint
                  </Button>
                )}
              </div>
            </div>
            <div id={`backlog-group-${group}`} hidden={!expanded}>
              {sprint?.goal && (
                <p className="td-backlog__goal">{sprint.goal}</p>
              )}
              {visible.length === 0 ? (
                <p className="td-backlog__empty">
                  {items.length ? 'No matching work items.' : 'No work items.'}
                </p>
              ) : (
                <ul className="td-backlog__items td-backlog__rows">
                  {visible.map((task) => (
                    <li key={task.id}>
                      <TaskPreviewLink
                        className="td-backlog__identity"
                        task={task}
                      >
                        <TaskTypeIcon type={task.type} decorative />
                        <small>{task.key}</small>{' '}
                        <span className="td-task-list__title">
                          <strong>{task.title}</strong>
                        </span>
                      </TaskPreviewLink>
                      <div className="td-backlog__row-meta">
                        <span
                          className="td-task-toolbar__status-badge"
                          data-color={task.status.color}
                        >
                          {task.status.name}
                        </span>
                        <TaskPriorityLabel priority={task.priority} iconOnly />
                        <span className="td-backlog__assignees">
                          <TaskAssigneeAvatars assignees={task.assignees} />
                        </span>
                      </div>
                      <BacklogTaskActions
                        task={task}
                        statuses={statuses}
                        canEdit={canAllocate}
                        pending={disabled}
                        destinations={task.parentTaskId ? [] : destinations}
                        onMove={(id) =>
                          void save(
                            () => api.move(task, id),
                            'Work item moved.',
                          )
                        }
                        onCopy={(value, kind) => void copy(value, kind)}
                        onUpdate={(patch) =>
                          void save(
                            () => taskApi.updateTask(task, patch),
                            'Work item updated.',
                          )
                        }
                        onDialog={(kind, trigger) =>
                          setTaskAction({ taskId: task.id, kind, trigger })
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
              {canAllocate && (
                <Button
                  className="td-backlog__create"
                  size="small"
                  variant="ghost"
                  startIcon={<IconPlus />}
                  disabled={disabled}
                  onClick={() => open({ kind: 'task', sprintId: sprint?.id })}
                >
                  New task
                </Button>
              )}
            </div>
          </section>
        )
      })}
      <section aria-label="Sprint history" className="td-backlog__section">
        <h3>Sprint history</h3>
        {finished.length === 0 ? (
          <p className="td-backlog__meta">No completed sprints.</p>
        ) : (
          <ul className="td-backlog__items">
            {finished.map((sprint) => (
              <li key={sprint.id}>
                <span>{sprint.name}</span>
                <span>
                  {sprint.completedAt &&
                    new Date(sprint.completedAt).toLocaleDateString()}
                </span>
                <Button
                  size="small"
                  variant="secondary"
                  aria-label={`View history for ${sprint.name}`}
                  disabled={disabled}
                  onClick={() => open({ kind: 'history', id: sprint.id })}
                >
                  View history
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {canAllocate && actionTask && taskAction && (
        <BacklogTaskActionDialog
          key={`${taskAction.kind}:${actionTask.id}`}
          kind={taskAction.kind}
          task={actionTask}
          trigger={taskAction.trigger}
          saving={busy}
          pending={disabled}
          onClose={() => setTaskAction(undefined)}
          onAssignees={(ids) =>
            save(
              () => taskApi.replaceAssignees(actionTask, ids),
              'Assignees updated.',
            )
          }
          onEstimate={(estimatedMinutes) =>
            void save(
              () => taskApi.updateTask(actionTask, { estimatedMinutes }),
              'Estimate updated.',
              () => setTaskAction(undefined),
            )
          }
          onDelete={() =>
            void save(
              () => taskApi.deleteTask(actionTask),
              'Work item deleted.',
              () => setTaskAction(undefined),
            )
          }
        />
      )}
      {panel && (
        <Dialog.Root
          open
          onOpenChange={(value) => {
            if (!value && !busy) open()
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="td-task-details__backdrop" />
            <Dialog.Viewport className="td-task-details__viewport">
              <Dialog.Popup className="td-task-modal__dialog td-backlog__dialog">
                <header className="td-backlog__header">
                  <Dialog.Title>{title ?? 'Sprint unavailable'}</Dialog.Title>
                  <Button
                    size="small"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => open()}
                  >
                    Close
                  </Button>
                </header>
                {loadNotice}
                {busy && <p role="status">Saving changes…</p>}
                {panel.kind === 'task' && canAllocate && (
                  <ContextualTaskCreatePanel
                    sprintId={panel.sprintId}
                    context={{
                      workspace,
                      project,
                      tasks,
                      statuses,
                      saveTask: (task) =>
                        task.projectId === project.id &&
                        task.workspaceId === workspace.id,
                    }}
                    onBusyChange={setBusy}
                    onFinish={(task) => {
                      open()
                      if (task) refresh()
                    }}
                  />
                )}
                {canManage &&
                  (panel.kind === 'create' || panel.kind === 'edit') && (
                    <SprintForm
                      sprint={selected}
                      disabled={
                        disabled ||
                        (panel.kind === 'edit' && selected?.status !== 'draft')
                      }
                      onSave={(draft) =>
                        save(
                          () =>
                            selected
                              ? api.update(selected, draft)
                              : api.create(draft),
                          selected ? 'Sprint updated.' : 'Sprint created.',
                        )
                      }
                    />
                  )}
                {canManage &&
                  panel.kind === 'delete' &&
                  selected?.status === 'draft' && (
                    <>
                      <p>Delete {selected.name}?</p>
                      <Button
                        variant="danger"
                        disabled={
                          disabled ||
                          tasks.some(({ sprintId }) => sprintId === selected.id)
                        }
                        onClick={() =>
                          void save(
                            () => api.remove(selected),
                            'Sprint deleted.',
                          )
                        }
                      >
                        Delete sprint
                      </Button>
                    </>
                  )}
                {canManage &&
                  panel.kind === 'complete' &&
                  selected?.status === 'active' && (
                    <Completion
                      api={api}
                      sprint={selected}
                      drafts={drafts}
                      tasks={tasks}
                      disabled={disabled}
                      revision={loaded.revision}
                      onComplete={(preview, destination) =>
                        save(
                          () => api.complete(selected.id, preview, destination),
                          'Sprint completed.',
                        )
                      }
                    />
                  )}
                {panel.kind === 'history' && selected && (
                  <History api={api} id={selected.id} sprints={sprints} />
                )}
                {(('id' in panel && !selected) ||
                  (panel.kind === 'edit' && selected?.status !== 'draft') ||
                  (panel.kind === 'delete' && selected?.status !== 'draft') ||
                  (panel.kind === 'complete' &&
                    selected?.status !== 'active')) && (
                  <Alert variant="warning">
                    This sprint is no longer available for this action.
                  </Alert>
                )}
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      <TaskPreview
        source="Backlog"
        projectContext={{ workspace, project }}
        tasks={tasks}
        statuses={statuses}
        onSave={savePreviewTask}
      />
    </div>
  )
}

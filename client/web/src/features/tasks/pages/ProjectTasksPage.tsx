import { Dialog } from '@base-ui/react/dialog'
import { useAppToast } from '../../../app/useAppToast'
import {
  IconAdjustmentsHorizontal,
  IconSquarePlus,
  IconX,
} from '@tabler/icons-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Outlet, useMatch, useNavigate, useSearchParams } from 'react-router'
import {
  projectSprintApi,
  type CompletionPreview,
  type Sprint,
} from '../../../api/project-sprint-api'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import {
  projectTaskStatusApi,
  type ProjectTaskStatus,
} from '../../../api/project-task-status-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, IconButton, Skeleton } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { canManageProjects } from '../../projects/project-permissions'
import { projectPath } from '../../projects/project-path'
import { BoardSprintPicker } from '../components/BoardSprintPicker'
import { BoardSettings } from '../components/BoardSettings'
import { SprintHistoryBoard } from '../components/SprintHistoryBoard'
import { TaskBoardToolbar } from '../components/TaskBoardToolbar'
import { TaskIconAction } from '../components/TaskIconAction'
import { TaskPreview } from '../components/TaskPreview'
import { TaskBoard } from '../components/TaskList'
import {
  useProjectTaskRoute,
  type TaskListRouteContext,
} from '../routes/task-route-context'
import { EMPTY_BOARD_VIEW, matchesBoardView } from '../task-board-view'
import { canManageTasks } from '../task-permissions'
import { Completion } from '../../projects/components/SprintDialogs'
import { sprintRequestError } from '../../projects/sprint-errors'
import './TaskPages.scss'

function resolveBoardScope(
  sprints: Sprint[] | undefined,
  requested: string | null,
) {
  const active = sprints?.find(({ status }) => status === 'active')
  const selected = sprints?.find(({ id }) => id === requested)
  if (requested === 'backlog') return { scope: 'backlog', active }
  if (selected) return { scope: selected.id, active, sprint: selected }
  if (active) return { scope: 'active', active, sprint: active }
  return { scope: 'backlog', active }
}

export function ProjectTasksPage() {
  const { workspace, project } = useProjectTaskRoute()
  return <ProjectTasksBoard key={`${workspace.id}/${project.id}`} />
}

function ProjectTasksBoard() {
  const navigate = useNavigate()
  const notify = useAppToast()
  const [params, setParams] = useSearchParams()
  const { workspace, project } = useProjectTaskRoute()
  const sprintEnabled = project.backlogSprintEnabled !== false
  const requestedScope = sprintEnabled ? params.get('boardScope') : null
  const taskCreateMatch = useMatch(
    `${projectPath(workspace.id, project.key)}/tasks/new`,
  )
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createTaskApi(client), [client])
  const statusApi = useMemo(
    () => projectTaskStatusApi(client, workspace.id, project.id),
    [client, workspace.id, project.id],
  )
  const sprintApi = useMemo(
    () => projectSprintApi(client, workspace.id, project.id),
    [client, workspace.id, project.id],
  )
  const [sprints, setSprints] = useState<Sprint[]>()
  const [loadedScope, setLoadedScope] = useState<string | null>()
  const loadSequence = useRef(0)
  const activeRequest = useRef<{ scope: string | null; signal: AbortSignal }>(
    null,
  )
  const [tasks, setTasks] = useState<WorkTask[]>()
  const [statuses, setStatuses] = useState<ProjectTaskStatus[]>()
  const [error, setError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)
  const [moving, setMoving] = useState(false)
  const [view, setView] = useState(EMPTY_BOARD_VIEW)
  const groupingKey = `tempodesk:board:${workspace.id}:${project.id}:group-by-parent`
  const [groupByParent, setGroupByParent] = useState(() => {
    try {
      return localStorage.getItem(groupingKey) === 'true'
    } catch {
      return false
    }
  })
  const [settingsEntry, setSettingsEntry] = useState<'add' | 'list'>()
  const [completionSprint, setCompletionSprint] = useState<Sprint>()
  const [completing, setCompleting] = useState(false)
  const [completionRevision, setCompletionRevision] = useState(0)
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const {
    scope,
    active: activeSprint,
    sprint,
  } = resolveBoardScope(sprints, requestedScope)
  const historical = sprint?.status === 'completed'
  const canManage = !historical && canManageTasks(workspace.role)
  const canConfigure = canManageProjects(workspace.role)

  function changeGrouping(enabled: boolean) {
    setGroupByParent(enabled)
    try {
      localStorage.setItem(groupingKey, String(enabled))
    } catch {
      // The selection still applies to this visit.
    }
  }

  function openSettings(
    entry: 'add' | 'list',
    event: MouseEvent<HTMLButtonElement>,
  ) {
    settingsTrigger.current = event.currentTarget
    setSettingsEntry(entry)
  }

  const fetchBoard = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([
        api.listTasks(workspace.id, project.id, signal),
        statusApi.list(),
        sprintEnabled
          ? sprintApi.list(signal)
          : Promise.resolve([] as Sprint[]),
      ]),
    [api, project.id, sprintApi, sprintEnabled, statusApi, workspace.id],
  )

  const applyBoard = useCallback(
    ([items, columns, nextSprints]: Awaited<ReturnType<typeof fetchBoard>>) => {
      setTasks(items)
      setStatuses(columns)
      setSprints(nextSprints)
      setLoadedScope(requestedScope)
      const { sprint: selected } = resolveBoardScope(
        nextSprints,
        requestedScope,
      )
      if (selected?.status !== 'completed') {
        const statusIds = new Set(columns.map(({ id }) => id))
        const assigneeIds = new Set(
          items
            .filter((task) => task.sprintId === (selected?.id ?? null))
            .flatMap(({ assignees }) =>
              assignees.length ? assignees.map(({ userId }) => userId) : [null],
            ),
        )
        setView((current) => ({
          ...current,
          statusIds: current.statusIds.filter((id) => statusIds.has(id)),
          assigneeIds: current.assigneeIds.filter((id) => assigneeIds.has(id)),
        }))
      }
      setError(undefined)
    },
    [
      requestedScope,
      setTasks,
      setStatuses,
      setSprints,
      setLoadedScope,
      setView,
      setError,
    ],
  )

  async function refreshBoard() {
    const request = activeRequest.current
    if (!request || request.scope !== requestedScope || request.signal.aborted)
      return
    const sequence = ++loadSequence.current
    try {
      const result = await fetchBoard(request.signal)
      if (sequence === loadSequence.current && !request.signal.aborted)
        applyBoard(result)
    } catch (reason) {
      if (sequence === loadSequence.current && !request.signal.aborted)
        throw reason
    }
  }

  async function completeSprint(
    preview: CompletionPreview,
    destination: string | null,
  ) {
    if (!completionSprint || completing) return
    setCompleting(true)
    try {
      await sprintApi.complete(completionSprint.id, preview, destination)
      setCompletionSprint(undefined)
      notify('Sprint completed.', 'success')
      try {
        await refreshBoard()
      } catch {
        retry()
      }
    } catch (reason) {
      const conflict = reason instanceof ApiError && reason.status === 409
      notify(
        sprintRequestError(reason, 'Unable to complete sprint.'),
        conflict ? 'warning' : 'error',
      )
      if (conflict) {
        await refreshBoard().catch(() => undefined)
        setCompletionRevision((value) => value + 1)
      }
    } finally {
      setCompleting(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    activeRequest.current = { scope: requestedScope, signal: controller.signal }
    const sequence = ++loadSequence.current
    void fetchBoard(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && sequence === loadSequence.current)
          applyBoard(result)
      })
      .catch(async (reason: unknown) => {
        if (controller.signal.aborted || sequence !== loadSequence.current)
          return
        if (reason instanceof ApiError && reason.status === 404) {
          const workspaces = await refreshWorkspaces().catch(() => undefined)
          if (
            !controller.signal.aborted &&
            workspaces &&
            !workspaces.some((item) => item.id === workspace.id)
          ) {
            navigate('/app', { replace: true })
          } else if (!controller.signal.aborted) {
            setError('Tasks are unavailable for this project.')
          }
          return
        }
        setError(
          reason instanceof ApiError && reason.status === 403
            ? 'You do not have permission to view tasks in this project.'
            : 'Unable to load tasks. Please try again.',
        )
      })
    return () => controller.abort()
  }, [
    applyBoard,
    fetchBoard,
    loadVersion,
    navigate,
    refreshWorkspaces,
    requestedScope,
    workspace.id,
  ])

  const scopedTasks = useMemo(
    () => tasks?.filter((task) => task.sprintId === (sprint?.id ?? null)),
    [sprint?.id, tasks],
  )
  function retry() {
    setTasks(undefined)
    setStatuses(undefined)
    setError(undefined)
    setLoadVersion((value) => value + 1)
  }

  function openCreate(status?: string, parentId?: string) {
    const path = `${projectPath(workspace.id, project.key)}/tasks/new`
    const next = new URLSearchParams(params)
    if (status) next.set('statusId', status)
    else next.delete('statusId')
    if (parentId) next.set('parent', parentId)
    else next.delete('parent')
    next.delete('preview')
    next.delete('previewEdit')
    navigate({ pathname: path, search: next.toString() })
  }

  function saveTask(task: WorkTask) {
    if (task.workspaceId !== workspace.id || task.projectId !== project.id) {
      return false
    }
    setTasks((current) => {
      if (!current?.some((item) => item.id === task.id)) {
        return [...(current ?? []), task]
      }
      return current.map((item) => (item.id === task.id ? task : item))
    })
    return true
  }

  async function moveTask(
    task: WorkTask,
    status: string,
    beforeTaskId: string | null,
  ) {
    if (
      moving ||
      !canManage ||
      loadedScope !== requestedScope ||
      task.sprintId !== (sprint?.id ?? null)
    )
      return
    setMoving(true)
    try {
      await api.moveTask(task, status, beforeTaskId)
      notify('Task moved.', 'success')
    } catch (reason) {
      const conflict = reason instanceof ApiError && reason.status === 409
      notify(
        conflict
          ? 'This task changed while you were moving it. Try again.'
          : 'Unable to move the task. Please try again.',
        conflict ? 'warning' : 'error',
      )
    }
    try {
      await refreshBoard()
    } catch {
      setError('Unable to refresh tasks. Please try again.')
    } finally {
      setMoving(false)
    }
  }

  let boardSearch: ReactNode
  let boardActions: ReactNode
  let content
  if (error) {
    content = (
      <Alert variant="error" role="alert" title="Tasks unavailable">
        <p>{error}</p>
        <Button size="small" variant="secondary" onClick={retry}>
          Try again
        </Button>
      </Alert>
    )
  } else if (
    !scopedTasks ||
    !statuses ||
    !sprints ||
    loadedScope !== requestedScope
  ) {
    content = <Skeleton label="Loading tasks" layout="board" />
  } else if (historical && sprint) {
    content = (
      <SprintHistoryBoard key={sprint.id} sprint={sprint} api={sprintApi} />
    )
  } else {
    const tasks = scopedTasks
    const query = view.query.trim().toLowerCase()
    const matchedSubtaskParents = new Set<string>()
    if (query && !groupByParent) {
      for (const task of tasks) {
        if (task.parentTaskId && task.key.toLowerCase().includes(query))
          matchedSubtaskParents.add(task.parentTaskId)
      }
    }
    const viewWithoutQuery = { ...view, query: '' }
    const parentIds = new Set(
      tasks.flatMap(({ parentTaskId }) => (parentTaskId ? [parentTaskId] : [])),
    )
    const boardTasks = groupByParent
      ? tasks.filter((task) => !parentIds.has(task.id))
      : tasks.filter((task) => !task.parentTaskId)
    const searchOnly = { ...EMPTY_BOARD_VIEW, query }
    const matchingParents = new Set(
      groupByParent && query
        ? tasks
            .filter(
              (task) =>
                parentIds.has(task.id) && matchesBoardView(task, searchOnly),
            )
            .map(({ id }) => id)
        : [],
    )
    const visibleTaskIds = new Set(
      boardTasks
        .filter((task) => {
          const parentMatches =
            groupByParent &&
            task.parentTaskId &&
            matchingParents.has(task.parentTaskId)
          const showChildren =
            matchedSubtaskParents.has(task.id) || parentMatches
          return matchesBoardView(task, showChildren ? viewWithoutQuery : view)
        })
        .map(({ id }) => id),
    )
    const hasActiveView = !!(
      view.query.trim() ||
      view.priorities.length ||
      view.assigneeIds.length ||
      view.statusIds.length
    )
    boardSearch = (
      <TaskBoardToolbar
        tasks={boardTasks}
        statuses={statuses}
        view={view}
        onChange={setView}
      />
    )
    boardActions = (
      <>
        {canManage && !taskCreateMatch && (
          <TaskIconAction
            label="New task"
            variant="primary"
            onClick={() => openCreate()}
          >
            <IconSquarePlus aria-hidden="true" />
          </TaskIconAction>
        )}
        <TaskIconAction
          label="Board settings"
          variant="secondary"
          aria-haspopup="dialog"
          onClick={(event) => openSettings('list', event)}
        >
          <IconAdjustmentsHorizontal aria-hidden="true" />
        </TaskIconAction>
      </>
    )
    content = (
      <>
        {hasActiveView && visibleTaskIds.size === 0 && (
          <div className="td-task-toolbar__empty">
            <span role="status">No matching tasks</span>
            <Button
              size="small"
              variant="secondary"
              onClick={() => setView(EMPTY_BOARD_VIEW)}
            >
              Clear search and filters
            </Button>
          </div>
        )}
        <TaskBoard
          tasks={tasks}
          statuses={statuses}
          visibleTaskIds={visibleTaskIds}
          matchedSubtaskParents={matchedSubtaskParents}
          groupByParent={groupByParent}
          moving={moving}
          onMove={canManage ? moveTask : undefined}
          onCreate={canManage && !taskCreateMatch ? openCreate : undefined}
          onAddStatus={
            canConfigure ? (event) => openSettings('add', event) : undefined
          }
        />
        {settingsEntry && (
          <BoardSettings
            initialPanel={settingsEntry}
            finalFocus={settingsTrigger}
            onClose={() => setSettingsEntry(undefined)}
            statuses={statuses}
            api={statusApi}
            refresh={() => refreshBoard()}
            canConfigure={canConfigure}
            groupByParent={groupByParent}
            onGroupByParentChange={changeGrouping}
          />
        )}
      </>
    )
  }

  return (
    <section className="td-task-workspace" aria-labelledby="project-board-tab">
      <div className="td-task-workspace__list">
        {sprints && (
          <div className="td-board-options">
            {boardSearch}
            <div className="td-board-options__actions">
              {sprintEnabled && (
                <BoardSprintPicker
                  scope={scope}
                  sprint={sprint}
                  sprints={sprints}
                  activeSprint={activeSprint}
                  disabled={moving || completing}
                  onComplete={
                    canConfigure && tasks ? setCompletionSprint : undefined
                  }
                  onChange={(value) => {
                    const next = new URLSearchParams(params)
                    next.set('boardScope', value)
                    next.delete('historyTask')
                    setSettingsEntry(undefined)
                    setParams(next, { preventScrollReset: true })
                  }}
                />
              )}
              {boardActions}
            </div>
          </div>
        )}
        {moving && <p role="status">Saving task position…</p>}
        {content}
      </div>
      {sprintEnabled && completionSprint && sprints && tasks && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !completing) setCompletionSprint(undefined)
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="td-board-settings__backdrop" />
            <Dialog.Viewport className="td-board-settings__viewport">
              <Dialog.Popup className="td-board-settings__panel">
                <header className="td-board-settings__header">
                  <Dialog.Title>Complete sprint</Dialog.Title>
                  <Dialog.Close
                    render={
                      <IconButton
                        size="small"
                        aria-label="Close"
                        disabled={completing}
                      />
                    }
                  >
                    <IconX />
                  </Dialog.Close>
                </header>
                <div className="td-board-settings__body">
                  {sprints.some(
                    ({ id, status }) =>
                      id === completionSprint.id && status === 'active',
                  ) ? (
                    <Completion
                      api={sprintApi}
                      sprint={completionSprint}
                      drafts={sprints.filter(
                        ({ status }) => status === 'draft',
                      )}
                      tasks={tasks}
                      disabled={completing}
                      revision={completionRevision}
                      onComplete={completeSprint}
                    />
                  ) : (
                    <Alert variant="warning">
                      This sprint is no longer active.
                    </Alert>
                  )}
                </div>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      {!historical && (
        <TaskPreview
          source="Board"
          projectContext={{ workspace, project }}
          tasks={tasks}
          statuses={statuses}
          onSave={saveTask}
        />
      )}
      <Outlet
        context={
          {
            workspace,
            project,
            tasks,
            loadError: error,
            boardSprintId: historical ? undefined : sprint?.id,
            boardCreationBlocked:
              !sprints || historical || loadedScope !== requestedScope,
            statuses,
            saveTask,
          } satisfies TaskListRouteContext
        }
      />
    </section>
  )
}

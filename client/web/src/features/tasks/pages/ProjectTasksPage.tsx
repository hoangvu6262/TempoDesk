import { Toast } from '@base-ui/react/toast'
import { IconAdjustmentsHorizontal, IconSquarePlus } from '@tabler/icons-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { Outlet, useMatch, useNavigate } from 'react-router'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import {
  projectTaskStatusApi,
  type ProjectTaskStatus,
} from '../../../api/project-task-status-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { canManageProjects } from '../../projects/project-permissions'
import { projectPath } from '../../projects/project-path'
import { BoardSettings } from '../components/BoardSettings'
import { TaskBoardToolbar } from '../components/TaskBoardToolbar'
import { TaskIconAction } from '../components/TaskIconAction'
import { TaskBoard } from '../components/TaskList'
import {
  useProjectTaskRoute,
  type TaskListRouteContext,
} from '../routes/task-route-context'
import { EMPTY_BOARD_VIEW, matchesBoardView } from '../task-board-view'
import { canManageTasks } from '../task-permissions'
import './TaskPages.scss'

export function ProjectTasksPage() {
  const { workspace, project } = useProjectTaskRoute()
  return <ProjectTasksBoard key={`${workspace.id}/${project.id}`} />
}

function ProjectTasksBoard() {
  const navigate = useNavigate()
  const { add: notify } = Toast.useToastManager()
  const { workspace, project } = useProjectTaskRoute()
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
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const canManage = canManageTasks(workspace.role)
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

  useEffect(() => {
    let active = true
    void Promise.all([
      api.listTasks(workspace.id, project.id),
      statusApi.list(),
    ])
      .then(([items, columns]) => {
        if (active) {
          setStatuses(columns)
          setTasks((current) =>
            current
              ? [
                  ...items,
                  ...current.filter(
                    (task) => !items.some((item) => item.id === task.id),
                  ),
                ]
              : items,
          )
        }
      })
      .catch(async (reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 404) {
          const workspaces = await refreshWorkspaces().catch(() => undefined)
          if (
            active &&
            workspaces &&
            !workspaces.some((item) => item.id === workspace.id)
          ) {
            navigate('/app', { replace: true })
          } else if (active) {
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
    return () => {
      active = false
    }
  }, [
    api,
    loadVersion,
    navigate,
    project.id,
    refreshWorkspaces,
    statusApi,
    workspace.id,
  ])

  function retry() {
    setTasks(undefined)
    setStatuses(undefined)
    setError(undefined)
    setLoadVersion((value) => value + 1)
  }

  function openCreate(status?: string) {
    const path = `${projectPath(workspace.id, project.key)}/tasks/new`
    navigate(status ? `${path}?statusId=${encodeURIComponent(status)}` : path)
  }

  const saveTask = useCallback(
    (task: WorkTask) => {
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
    },
    [project.id, workspace.id],
  )

  async function moveTask(
    task: WorkTask,
    status: string,
    beforeTaskId: string | null,
  ) {
    if (moving || !canManage) return
    setMoving(true)
    try {
      await api.moveTask(task, status, beforeTaskId)
      notify({ title: 'Task moved.', type: 'success' })
    } catch (reason) {
      const conflict = reason instanceof ApiError && reason.status === 409
      notify({
        type: conflict ? 'warning' : 'error',
        priority: 'high',
        title: conflict
          ? 'This task changed while you were moving it. Try again.'
          : 'Unable to move the task. Please try again.',
      })
    }
    try {
      await refreshBoard()
    } catch {
      setError('Unable to refresh tasks. Please try again.')
    } finally {
      setMoving(false)
    }
  }

  async function refreshBoard() {
    const [items, columns] = await Promise.all([
      api.listTasks(workspace.id, project.id),
      statusApi.list(),
    ])
    setTasks(items)
    setStatuses(columns)
    setView((current) => ({
      ...current,
      statusIds: current.statusIds.filter((id) =>
        columns.some((column) => column.id === id),
      ),
    }))
  }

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
  } else if (!tasks || !statuses) {
    content = (
      <div className="td-task-workspace__state" role="status">
        <Spinner /> Loading tasks…
      </div>
    )
  } else {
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
    content = (
      <>
        <div className="td-board-options">
          <TaskBoardToolbar
            tasks={boardTasks}
            statuses={statuses}
            view={view}
            onChange={setView}
          />
          <div className="td-board-options__actions">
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
          </div>
        </div>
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
            refresh={refreshBoard}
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
        {moving && <p role="status">Saving task position…</p>}
        {content}
      </div>
      <Outlet
        context={
          {
            workspace,
            project,
            tasks,
            loadError: error,
            statuses,
            saveTask,
          } satisfies TaskListRouteContext
        }
      />
    </section>
  )
}

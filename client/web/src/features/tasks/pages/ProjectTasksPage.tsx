import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useMatch, useNavigate } from 'react-router'
import {
  createTaskApi,
  type TaskStatus,
  type WorkTask,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { TaskBoardToolbar } from '../components/TaskBoardToolbar'
import { TaskBoard } from '../components/TaskList'
import {
  useProjectTaskRoute,
  type TaskListRouteContext,
} from '../routes/task-route-context'
import { EMPTY_BOARD_VIEW, matchesBoardView } from '../task-board-view'
import { canManageTasks } from '../task-permissions'
import './TaskPages.scss'

export function ProjectTasksPage() {
  const navigate = useNavigate()
  const { workspace, project } = useProjectTaskRoute()
  const taskCreateMatch = useMatch(
    `/app/workspaces/${workspace.id}/projects/${project.id}/tasks/new`,
  )
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createTaskApi(client), [client])
  const [tasks, setTasks] = useState<WorkTask[]>()
  const [error, setError] = useState<string>()
  const [loadVersion, setLoadVersion] = useState(0)
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState<string>()
  const [view, setView] = useState(EMPTY_BOARD_VIEW)
  const canManage = canManageTasks(workspace.role)

  useEffect(() => {
    let active = true
    void api
      .listTasks(workspace.id, project.id)
      .then((items) => {
        if (active) {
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
  }, [api, loadVersion, navigate, project.id, refreshWorkspaces, workspace.id])

  function retry() {
    setTasks(undefined)
    setError(undefined)
    setMoveError(undefined)
    setLoadVersion((value) => value + 1)
  }

  function openCreate(status?: TaskStatus) {
    const path = `/app/workspaces/${encodeURIComponent(workspace.id)}/projects/${encodeURIComponent(project.id)}/tasks/new`
    navigate(status ? `${path}?status=${encodeURIComponent(status)}` : path)
  }

  const addTask = useCallback(
    (task: WorkTask) => {
      if (task.workspaceId !== workspace.id || task.projectId !== project.id) {
        return false
      }
      setTasks((current) => [...(current ?? []), task])
      return true
    },
    [project.id, workspace.id],
  )

  async function moveTask(
    task: WorkTask,
    status: TaskStatus,
    beforeTaskId: string | null,
  ) {
    if (moving || !canManage) return
    setMoving(true)
    setMoveError(undefined)
    try {
      await api.moveTask(task, status, beforeTaskId)
    } catch (reason) {
      setMoveError(
        reason instanceof ApiError && reason.status === 409
          ? 'This task changed while you were moving it. Try again.'
          : 'Unable to move the task. Please try again.',
      )
    }
    try {
      setTasks(await api.listTasks(workspace.id, project.id))
    } catch {
      setError('Unable to refresh tasks. Please try again.')
    } finally {
      setMoving(false)
    }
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
  } else if (!tasks) {
    content = (
      <div className="td-task-workspace__state" role="status">
        <Spinner /> Loading tasks…
      </div>
    )
  } else {
    const visibleTaskIds = new Set(
      tasks
        .filter(
          (task) => task.parentTaskId === null && matchesBoardView(task, view),
        )
        .map((task) => task.id),
    )
    const hasActiveView = !!(
      view.query.trim() ||
      view.priorities.length ||
      view.assigneeIds.length
    )
    content = (
      <>
        <TaskBoardToolbar tasks={tasks} view={view} onChange={setView} />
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
          visibleTaskIds={visibleTaskIds}
          workspaceId={workspace.id}
          projectId={project.id}
          moving={moving}
          onMove={canManage ? moveTask : undefined}
          onCreate={canManage && !taskCreateMatch ? openCreate : undefined}
        />
      </>
    )
  }

  return (
    <section className="td-task-workspace" aria-labelledby="tasks-heading">
      <div className="td-task-workspace__list">
        <div className="td-task-workspace__header">
          <h2 id="tasks-heading" tabIndex={-1}>
            Tasks
          </h2>
          {canManage && !taskCreateMatch && (
            <Button
              size="small"
              disabled={!tasks || !!error || moving}
              onClick={() => openCreate()}
            >
              New task
            </Button>
          )}
        </div>
        {moveError && !error && (
          <Alert variant="error" role="alert" title="Task move failed">
            <p>{moveError}</p>
          </Alert>
        )}
        {moving && <p role="status">Saving task position…</p>}
        {content}
      </div>
      <Outlet
        context={
          {
            workspace,
            project,
            tasks,
            addTask,
          } satisfies TaskListRouteContext
        }
      />
    </section>
  )
}

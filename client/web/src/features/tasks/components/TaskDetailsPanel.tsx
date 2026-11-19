import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, Spinner } from '../../../ui'
import { useTaskListRoute } from '../routes/task-route-context'
import {
  formatTaskDate,
  formatTaskEstimate,
  taskPriorityLabel,
  taskStatusLabel,
} from '../task-display'

type TaskDetailsPanelContentProps = {
  taskId?: string
}

function TaskDetailsPanelContent({ taskId }: TaskDetailsPanelContentProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { workspace, project, tasks } = useTaskListRoute()
  const { client } = useApiRuntime()
  const api = useMemo(() => createTaskApi(client), [client])
  const cachedTask = tasks?.find(
    (task) =>
      task.id === taskId &&
      task.workspaceId === workspace.id &&
      task.projectId === project.id,
  )
  const [loadedTask, setLoadedTask] = useState<WorkTask>()
  const [error, setError] = useState<string>()
  const [notFound, setNotFound] = useState(!taskId)
  const [loadVersion, setLoadVersion] = useState(0)
  const task = cachedTask ?? loadedTask
  const tasksPath = `/app/workspaces/${encodeURIComponent(workspace.id)}/projects/${encodeURIComponent(project.id)}/tasks`

  useEffect(() => {
    headingRef.current?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') navigate(tasksPath)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [navigate, tasksPath])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    if (!taskId || cachedTask) return
    let active = true
    void api
      .getTask(workspace.id, taskId)
      .then((item) => {
        if (!active) return
        if (
          item.workspaceId !== workspace.id ||
          item.projectId !== project.id
        ) {
          setNotFound(true)
          return
        }
        setLoadedTask(item)
      })
      .catch((reason: unknown) => {
        if (!active) return
        if (reason instanceof ApiError && reason.status === 404) {
          setNotFound(true)
          return
        }
        setError(
          reason instanceof ApiError && reason.status === 403
            ? 'You do not have permission to view this task.'
            : 'Unable to load this task. Please try again.',
        )
      })
    return () => {
      active = false
    }
  }, [api, cachedTask, loadVersion, project.id, taskId, workspace.id])

  function close() {
    navigate(tasksPath)
  }

  function retry() {
    setLoadedTask(undefined)
    setError(undefined)
    setNotFound(false)
    setLoadVersion((value) => value + 1)
  }

  const heading = task?.title ?? (notFound ? 'Task not found' : 'Task details')
  const success =
    typeof location.state === 'object' &&
    location.state !== null &&
    'success' in location.state &&
    typeof location.state.success === 'string'
      ? location.state.success
      : undefined

  return (
    <div
      className="td-task-modal"
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <aside
        className="td-task-modal__dialog td-task-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-panel-heading"
      >
        <header className="td-task-panel__header">
          <h2 id="task-panel-heading" ref={headingRef} tabIndex={-1}>
            {heading}
          </h2>
          <Button size="small" variant="ghost" onClick={close}>
            Close
          </Button>
        </header>

        {success && (
          <Alert variant="success" role="status">
            {success}
          </Alert>
        )}

        {notFound ? (
          <p className="td-task-panel__empty" role="status">
            This task is unavailable in the current project.
          </p>
        ) : error ? (
          <Alert variant="error" role="alert" title="Task unavailable">
            <p>{error}</p>
            <Button size="small" variant="secondary" onClick={retry}>
              Try again
            </Button>
          </Alert>
        ) : !task ? (
          <div className="td-task-panel__loading" role="status">
            <Spinner /> Loading task…
          </div>
        ) : (
          <div className="td-task-panel__body">
            <p className="td-task-panel__description">
              {task.description || 'No description'}
            </p>
            <dl className="td-task-panel__details">
              <div>
                <dt>Type</dt>
                <dd>{task.parentTaskId ? 'Subtask' : 'Task'}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{taskStatusLabel(task.status)}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{taskPriorityLabel(task.priority)}</dd>
              </div>
              <div>
                <dt>Start date</dt>
                <dd>{formatTaskDate(task.startDate)}</dd>
              </div>
              <div>
                <dt>Due date</dt>
                <dd>{formatTaskDate(task.dueDate)}</dd>
              </div>
              <div>
                <dt>Estimate</dt>
                <dd>{formatTaskEstimate(task.estimatedMinutes)}</dd>
              </div>
            </dl>

            <section aria-labelledby="task-assignees-heading">
              <h3 id="task-assignees-heading">Assignees</h3>
              {task.assignees.length === 0 ? (
                <p>Unassigned</p>
              ) : (
                <ul className="td-task-panel__chips">
                  {task.assignees.map((assignee) => (
                    <li key={assignee.userId}>{assignee.email}</li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="task-labels-heading">
              <h3 id="task-labels-heading">Labels</h3>
              {task.labels.length === 0 ? (
                <p>No labels</p>
              ) : (
                <ul className="td-task-panel__chips">
                  {task.labels.map((label) => (
                    <li key={label.id}>{label.name}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </aside>
    </div>
  )
}

export function TaskDetailsPanel() {
  const { taskId } = useParams()
  return <TaskDetailsPanelContent key={taskId ?? 'missing'} taskId={taskId} />
}

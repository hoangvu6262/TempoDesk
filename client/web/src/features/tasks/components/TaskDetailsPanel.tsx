import { Dialog } from '@base-ui/react/dialog'
import { IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { createTaskApi, type WorkTask } from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, IconButton, Spinner } from '../../../ui'
import { useTaskListRoute } from '../routes/task-route-context'
import { TaskDetailsView } from './TaskDetailsView'

type TaskDetailsPanelContentProps = {
  taskId?: string
}

function TaskDetailsPanelContent({ taskId }: TaskDetailsPanelContentProps) {
  const navigate = useNavigate()
  const location = useLocation()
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

  const heading = (
    <Dialog.Title className="td-task-details__title">
      {task?.title ?? (notFound ? 'Task not found' : 'Task details')}
    </Dialog.Title>
  )
  const success =
    typeof location.state === 'object' &&
    location.state !== null &&
    'success' in location.state &&
    typeof location.state.success === 'string'
      ? location.state.success
      : undefined

  return (
    <Dialog.Root
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-task-details__backdrop" />
        <Dialog.Viewport className="td-task-details__viewport">
          <Dialog.Popup className="td-task-details" aria-modal="true">
            <header className="td-task-details__topbar">
              <span>{project.name} / Tasks</span>
              <Dialog.Close
                render={
                  <IconButton size="small" aria-label="Close task details" />
                }
              >
                <IconX />
              </Dialog.Close>
            </header>

            {success && (
              <Alert variant="success" role="status">
                {success}
              </Alert>
            )}

            {task && !notFound && !error ? (
              <TaskDetailsView task={task} heading={heading} />
            ) : (
              <div className="td-task-details__fallback">
                {heading}
                {notFound ? (
                  <p className="td-task-details__empty" role="status">
                    This task is unavailable in the current project.
                  </p>
                ) : error ? (
                  <Alert variant="error" role="alert" title="Task unavailable">
                    <p>{error}</p>
                    <Button size="small" variant="secondary" onClick={retry}>
                      Try again
                    </Button>
                  </Alert>
                ) : (
                  <div className="td-task-details__loading" role="status">
                    <Spinner /> Loading task…
                  </div>
                )}
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function TaskDetailsPanel() {
  const { taskId } = useParams()
  return <TaskDetailsPanelContent key={taskId ?? 'missing'} taskId={taskId} />
}

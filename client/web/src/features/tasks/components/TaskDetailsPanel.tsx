import { Dialog } from '@base-ui/react/dialog'
import { Toast } from '@base-ui/react/toast'
import { IconPencil, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router'
import {
  createTaskApi,
  type TaskDraft,
  type WorkTask,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, IconButton, Spinner } from '../../../ui'
import { projectPath } from '../../projects/project-path'
import { isTaskKey, taskPath } from '../routes/task-path'
import { useTaskListRoute } from '../routes/task-route-context'
import { taskActionError } from '../task-errors'
import { canManageTasks } from '../task-permissions'
import { TaskPreviewEditForm } from './TaskCreatePanel'
import { TaskDetailsView } from './TaskDetailsView'
import { TaskHistory } from './TaskHistory'
import { TaskIdentity, TaskTypeIcon } from './TaskIdentity'
import { TaskAssigneeEditor, TaskLabelEditor } from './TaskMetadataEditors'
import { TaskSubtasks } from './TaskSubtasks'

type TaskDetailsPanelContentProps = {
  taskId?: string
}

function TaskDetailsPanelContent({ taskId }: TaskDetailsPanelContentProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { add: notify } = Toast.useToastManager()
  const { workspace, project, tasks, loadError, statuses, saveTask } =
    useTaskListRoute()
  const { client } = useApiRuntime()
  const api = useMemo(() => createTaskApi(client), [client])
  const shortKey = !!taskId && isTaskKey(taskId)
  const cachedTask = tasks?.find(
    (task) =>
      (shortKey ? task.key === taskId?.toUpperCase() : task.id === taskId) &&
      task.workspaceId === workspace.id &&
      task.projectId === project.id,
  )
  const [loadedTask, setLoadedTask] = useState<WorkTask>()
  const [requestError, setError] = useState<string>()
  const [missing, setNotFound] = useState(!taskId)
  const [loadVersion, setLoadVersion] = useState(0)
  const task = cachedTask ?? loadedTask
  const notFound = missing || (shortKey && !!tasks && !cachedTask)
  const error = shortKey ? loadError : requestError
  const parentTask = tasks?.find(({ id }) => id === task?.parentTaskId)
  const [isSaving, setSaving] = useState(false)
  const [isEditing, setEditing] = useState(false)
  const [isEditBusy, setEditBusy] = useState(false)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [staleTask, setStaleTask] = useState<WorkTask>()
  const canManage = canManageTasks(workspace.role)
  const tasksPath = `${projectPath(workspace.id, project.key)}/tasks`

  useEffect(() => {
    if (!taskId || cachedTask || shortKey) return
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
  }, [api, cachedTask, loadVersion, project.id, shortKey, taskId, workspace.id])

  function close() {
    navigate(tasksPath)
  }

  function retry() {
    if (shortKey) {
      window.location.reload()
      return
    }
    setLoadedTask(undefined)
    setError(undefined)
    setNotFound(false)
    setLoadVersion((value) => value + 1)
  }

  function acceptTask(item: WorkTask, expectedId: string) {
    if (item.id !== expectedId || !saveTask(item)) {
      throw new Error(
        'Task response did not match the requested project and task.',
      )
    }
    if (item.id === taskId) setLoadedTask(item)
  }

  async function runAction(
    action: () => Promise<void>,
    successMessage: string,
  ) {
    if (!canManage || isSaving) return false
    setSaving(true)
    try {
      await action()
      notify({ title: successMessage, type: 'success' })
      setHistoryVersion((version) => version + 1)
      return true
    } catch (reason: unknown) {
      notify({
        type:
          reason instanceof ApiError && reason.status === 409
            ? 'warning'
            : 'error',
        priority: 'high',
        title: taskActionError(
          reason,
          'Unable to save this change. Please try again.',
        ),
      })
      return false
    } finally {
      setSaving(false)
    }
  }

  function updateTask(
    item: WorkTask,
    patch: Partial<TaskDraft>,
    successMessage: string,
  ) {
    return runAction(async () => {
      try {
        acceptTask(await api.updateTask(item, patch), item.id)
      } catch (reason: unknown) {
        if (reason instanceof ApiError && reason.status === 409)
          setStaleTask(item)
        throw reason
      }
    }, successMessage)
  }

  function reloadTask(item: WorkTask) {
    void runAction(async () => {
      acceptTask(await api.getTask(workspace.id, item.id), item.id)
      setStaleTask(undefined)
    }, 'Latest version loaded.')
  }

  if (task && !error && !notFound && task.key !== taskId) {
    return (
      <Navigate
        replace
        to={{
          pathname: taskPath(task),
          search: location.search,
          hash: location.hash,
        }}
      />
    )
  }

  const heading = (
    <Dialog.Title className="td-task-details__title">
      {task?.title ?? (notFound ? 'Task not found' : 'Task details')}
    </Dialog.Title>
  )
  return (
    <Dialog.Root
      open
      onOpenChange={(isOpen) => {
        if (!isOpen && !isSaving && !isEditBusy) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-task-details__backdrop" />
        <Dialog.Viewport className="td-task-details__viewport">
          <Dialog.Popup className="td-task-details" aria-modal="true">
            <header className="td-task-details__topbar">
              <span className="td-task-details__breadcrumbs">
                <span>{project.name} / Board</span>
                {task && <TaskIdentity task={task} />}
              </span>
              <div className="td-task-details__topbar-actions">
                {task && canManage && !notFound && !error && (
                  <IconButton
                    size="small"
                    aria-label="Edit task"
                    title="Edit task"
                    aria-expanded={isEditing}
                    disabled={
                      isSaving || isEditBusy || isEditing || !!staleTask
                    }
                    onClick={() => setEditing(true)}
                  >
                    <IconPencil />
                  </IconButton>
                )}
                <Dialog.Close
                  render={
                    <IconButton
                      size="small"
                      aria-label="Close task details"
                      disabled={isSaving || isEditBusy}
                    />
                  }
                >
                  <IconX />
                </Dialog.Close>
              </div>
            </header>

            <div className="td-task-details__body">
              {staleTask && (
                <Button
                  className="td-task-details__reload"
                  size="small"
                  variant="secondary"
                  loading={isSaving}
                  onClick={() => reloadTask(staleTask)}
                >
                  Reload latest version
                </Button>
              )}

              {task && !notFound && !error ? (
                <TaskDetailsView
                  task={task}
                  statuses={statuses}
                  heading={heading}
                  disabled={isSaving || isEditing || !!staleTask}
                  onUpdate={
                    canManage
                      ? (patch, message) => updateTask(task, patch, message)
                      : undefined
                  }
                  editor={
                    isEditing && (
                      <TaskPreviewEditForm
                        task={task}
                        onBusyChange={setEditBusy}
                        onFinish={(savedTask) => {
                          setEditing(false)
                          if (!savedTask) return
                          setLoadedTask(savedTask)
                          setHistoryVersion((version) => version + 1)
                        }}
                      />
                    )
                  }
                  parentLink={
                    task.parentTaskId && (
                      <Link
                        className="td-task-details__parent-link"
                        title={parentTask?.title}
                        to={
                          parentTask
                            ? taskPath(parentTask)
                            : `${tasksPath}/${encodeURIComponent(task.parentTaskId)}`
                        }
                      >
                        {parentTask && <TaskTypeIcon type={parentTask.type} />}
                        <span>{parentTask?.key ?? 'Open parent task'}</span>
                      </Link>
                    )
                  }
                  assigneeEditor={
                    canManage && (
                      <TaskAssigneeEditor
                        task={task}
                        disabled={isSaving || isEditing}
                        onSave={(userIds) =>
                          runAction(async () => {
                            acceptTask(
                              await api.replaceAssignees(task, userIds),
                              task.id,
                            )
                          }, 'Assignees updated.')
                        }
                      />
                    )
                  }
                  labelEditor={
                    canManage && (
                      <TaskLabelEditor
                        task={task}
                        disabled={isSaving || isEditing}
                        onSave={(names) =>
                          runAction(async () => {
                            acceptTask(
                              await api.replaceLabels(task, names),
                              task.id,
                            )
                          }, 'Labels updated.')
                        }
                      />
                    )
                  }
                >
                  <TaskSubtasks
                    tasks={tasks}
                    boardPath={tasksPath}
                    parent={task}
                    canManage={canManage}
                    disabled={isSaving || !!staleTask}
                  />
                  <TaskHistory
                    api={api}
                    task={task}
                    version={historyVersion}
                    disabled={isSaving}
                    onAddComment={
                      canManage
                        ? (body) =>
                            runAction(async () => {
                              await api.addComment(task, body)
                            }, 'Comment posted.')
                        : undefined
                    }
                  />
                </TaskDetailsView>
              ) : (
                <div className="td-task-details__fallback">
                  {heading}
                  {notFound ? (
                    <p className="td-task-details__empty" role="status">
                      This task is unavailable in the current project.
                    </p>
                  ) : error ? (
                    <Alert
                      variant="error"
                      role="alert"
                      title="Task unavailable"
                    >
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
            </div>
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

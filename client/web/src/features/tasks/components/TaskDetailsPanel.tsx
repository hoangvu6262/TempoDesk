import { Dialog } from '@base-ui/react/dialog'
import { IconArrowUpRight, IconPencil, IconX } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  createTaskApi,
  type TaskDraft,
  type WorkTask,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, IconButton, Spinner } from '../../../ui'
import { useTaskListRoute } from '../routes/task-route-context'
import { taskActionError } from '../task-errors'
import { canManageTasks } from '../task-permissions'
import { TaskPreviewEditForm } from './TaskCreatePanel'
import { TaskDetailsView } from './TaskDetailsView'
import { TaskHistory } from './TaskHistory'
import { TaskAssigneeEditor, TaskLabelEditor } from './TaskMetadataEditors'
import { TaskSubtasks } from './TaskSubtasks'

type TaskDetailsPanelContentProps = {
  taskId?: string
}

type TaskFeedback = {
  variant: 'success' | 'error'
  message: string
}

function TaskDetailsPanelContent({ taskId }: TaskDetailsPanelContentProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { workspace, project, tasks, statuses, saveTask } = useTaskListRoute()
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
  const parentTask = tasks?.find(({ id }) => id === task?.parentTaskId)
  const [isSaving, setSaving] = useState(false)
  const [isEditing, setEditing] = useState(false)
  const [isEditBusy, setEditBusy] = useState(false)
  const [feedback, setFeedback] = useState<TaskFeedback | undefined>(() => {
    const state: unknown = location.state
    if (
      state &&
      typeof state === 'object' &&
      'success' in state &&
      typeof state.success === 'string'
    ) {
      return { variant: 'success', message: state.success }
    }
    return undefined
  })
  const [historyVersion, setHistoryVersion] = useState(0)
  const [staleTask, setStaleTask] = useState<WorkTask>()
  const canManage = canManageTasks(workspace.role)
  const tasksPath = `/app/workspaces/${encodeURIComponent(workspace.id)}/projects/${encodeURIComponent(project.id)}/tasks`

  useEffect(() => {
    if (feedback?.variant !== 'success') return
    const timeout = window.setTimeout(() => setFeedback(undefined), 5000)
    return () => window.clearTimeout(timeout)
  }, [feedback])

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
    setFeedback(undefined)
    try {
      await action()
      setFeedback({ variant: 'success', message: successMessage })
      setHistoryVersion((version) => version + 1)
      return true
    } catch (reason: unknown) {
      setFeedback({
        variant: 'error',
        message: taskActionError(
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

  function toggleSubtask(child: WorkTask, isDone: boolean) {
    const status = statuses?.find((item) =>
      isDone ? item.category === 'done' : item.isDefault,
    )
    if (status)
      void updateTask(child, { statusId: status.id }, 'Subtask updated.')
  }

  function reloadTask(item: WorkTask) {
    void runAction(async () => {
      acceptTask(await api.getTask(workspace.id, item.id), item.id)
      setStaleTask(undefined)
    }, 'Latest version loaded.')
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
              <span>{project.name} / Board</span>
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
                          setFeedback({
                            variant: 'success',
                            message: 'Task updated.',
                          })
                          setHistoryVersion((version) => version + 1)
                        }}
                      />
                    )
                  }
                  parentLink={
                    task.parentTaskId && (
                      <Link
                        className="td-task-details__parent-link"
                        to={`${tasksPath}/${encodeURIComponent(task.parentTaskId)}`}
                      >
                        <span>{parentTask?.title ?? 'Open parent task'}</span>
                        <IconArrowUpRight aria-hidden="true" />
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
                    onToggle={toggleSubtask}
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
            {feedback && (
              <div className="td-task-details__toast">
                <Alert variant={feedback.variant}>
                  <div className="td-task-details__toast-content">
                    <span
                      role={feedback.variant === 'error' ? 'alert' : 'status'}
                    >
                      {feedback.message}
                    </span>
                    <IconButton
                      size="small"
                      aria-label="Dismiss notification"
                      onClick={() => setFeedback(undefined)}
                    >
                      <IconX />
                    </IconButton>
                  </div>
                </Alert>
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

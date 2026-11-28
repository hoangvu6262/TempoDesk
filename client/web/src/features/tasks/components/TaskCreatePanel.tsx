import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import {
  createTaskApi,
  type TaskDraft,
  type TaskPriority,
  type TaskStatus,
  type WorkTask,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, FormField, Input, Select, Spinner } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { useTaskListRoute } from '../routes/task-route-context'
import { taskActionError, taskFieldError } from '../task-errors'
import { taskDraftChanges, toTaskDraft } from '../task-draft'
import { canManageTasks } from '../task-permissions'

const TASK_TITLE_MAX_LENGTH = 300

type FormDraft = {
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  startDate: string
  dueDate: string
  estimatedMinutes: string
}

const initialDraft: FormDraft = {
  title: '',
  description: '',
  status: 'todo',
  priority: 'none',
  startDate: '',
  dueDate: '',
  estimatedMinutes: '',
}

const STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

const PRIORITY_OPTIONS = [
  { value: 'none', label: 'No priority' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

export function TaskCreatePanel() {
  return <TaskFormPanel />
}

export function TaskEditPanel() {
  const { taskId } = useParams()
  const { workspace, project } = useTaskListRoute()
  return (
    <TaskEditEntry
      key={taskId}
      taskId={taskId ?? ''}
      workspaceId={workspace.id}
      projectId={project.id}
    />
  )
}

function TaskEditEntry({
  taskId,
  workspaceId,
  projectId,
}: {
  taskId: string
  workspaceId: string
  projectId: string
}) {
  const { client } = useApiRuntime()
  const navigate = useNavigate()
  const [task, setTask] = useState<WorkTask>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let isCurrent = true
    void createTaskApi(client)
      .getTask(workspaceId, taskId)
      .then((item) => {
        if (!isCurrent) return
        if (
          item.id !== taskId ||
          item.projectId !== projectId ||
          item.workspaceId !== workspaceId
        ) {
          setError('This task is unavailable in the current project.')
          return
        }
        setTask(item)
      })
      .catch((reason: unknown) => {
        if (isCurrent)
          setError(
            taskActionError(
              reason,
              'Unable to load this task. Please try again.',
            ),
          )
      })
    return () => {
      isCurrent = false
    }
  }, [attempt, client, projectId, taskId, workspaceId])

  if (task) return <TaskFormPanel originalTask={task} />
  if (!error)
    return (
      <p className="td-task-workspace__state" role="status">
        <Spinner /> Loading task…
      </p>
    )
  return (
    <Alert variant="error" role="alert" title="Task unavailable">
      <p>{error}</p>
      <Button
        size="small"
        variant="secondary"
        onClick={() => {
          setError(undefined)
          setAttempt((value) => value + 1)
        }}
      >
        Try again
      </Button>
      <Button size="small" variant="ghost" onClick={() => navigate('..')}>
        Back to board
      </Button>
    </Alert>
  )
}

function TaskFormPanel({ originalTask }: { originalTask?: WorkTask }) {
  const navigate = useNavigate()
  const { workspace, project, saveTask } = useTaskListRoute()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createTaskApi(client), [client])
  const [params] = useSearchParams()
  const parentTaskId = originalTask
    ? undefined
    : params.get('parent') || undefined
  const [currentTask, setCurrentTask] = useState(originalTask)
  const [hasConflict, setConflict] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [draft, setDraft] = useState<FormDraft>(() => {
    if (originalTask)
      return {
        title: originalTask.title,
        description: originalTask.description ?? '',
        status: originalTask.status,
        priority: originalTask.priority,
        startDate: originalTask.startDate ?? '',
        dueDate: originalTask.dueDate ?? '',
        estimatedMinutes: originalTask.estimatedMinutes?.toString() ?? '',
      }
    const status = params.get('status')
    return {
      ...initialDraft,
      status: status === 'in_progress' || status === 'done' ? status : 'todo',
    }
  })
  const [submitting, setSubmitting] = useState(false)
  const [disabled, setDisabled] = useState(false)
  const [requestError, setRequestError] = useState<string>()
  const [serverError, setServerError] = useState<unknown>()
  const [titleError, setTitleError] = useState<string>()
  const [dueDateError, setDueDateError] = useState<string>()
  const [estimateError, setEstimateError] = useState<string>()
  const projectPath = `/app/workspaces/${encodeURIComponent(workspace.id)}/projects/${encodeURIComponent(project.id)}`
  const tasksPath = `${projectPath}/tasks`
  const returnTaskId = originalTask?.id ?? parentTaskId
  const returnPath = returnTaskId
    ? `${tasksPath}/${encodeURIComponent(returnTaskId)}`
    : tasksPath
  const isBusy = submitting || reloading
  const allowed = canManageTasks(workspace.role)
  const formTitle = originalTask
    ? 'Edit task'
    : parentTaskId
      ? 'New subtask'
      : 'New task'

  function close() {
    if (!isBusy) navigate(returnPath, { replace: true })
  }

  async function reloadTask() {
    if (!originalTask || isBusy) return
    setReloading(true)
    try {
      const latest = await api.getTask(workspace.id, originalTask.id)
      if (latest.id !== originalTask.id || !saveTask(latest)) {
        setRequestError('This task is no longer available in this project.')
        return
      }
      setCurrentTask(latest)
      setConflict(false)
      setRequestError(undefined)
    } catch (reason: unknown) {
      setRequestError(
        taskActionError(
          reason,
          'Unable to reload this task. Please try again.',
        ),
      )
    } finally {
      setReloading(false)
    }
  }

  function updateDraft<K extends keyof FormDraft>(key: K, value: FormDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (!hasConflict) setRequestError(undefined)
    setServerError(undefined)
    if (key === 'title') setTitleError(undefined)
    if (key === 'startDate' || key === 'dueDate') setDueDateError(undefined)
    if (key === 'estimatedMinutes') setEstimateError(undefined)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (isBusy || disabled || !allowed || hasConflict) return

    const title = draft.title.trim()
    const nextTitleError = !title
      ? 'Title is required.'
      : title.length > TASK_TITLE_MAX_LENGTH
        ? 'Title is too long.'
        : undefined
    const nextDueDateError =
      draft.startDate && draft.dueDate && draft.dueDate < draft.startDate
        ? 'Due date cannot be before start date.'
        : undefined
    const estimate = draft.estimatedMinutes
      ? Number(draft.estimatedMinutes)
      : null
    const nextEstimateError =
      draft.estimatedMinutes &&
      (!/^\d+$/.test(draft.estimatedMinutes) ||
        !estimate ||
        !Number.isSafeInteger(estimate) ||
        estimate <= 0 ||
        estimate > 2_147_483_647)
        ? 'Estimate must be a whole number between 1 and 2,147,483,647.'
        : undefined

    setTitleError(nextTitleError)
    setDueDateError(nextDueDateError)
    setEstimateError(nextEstimateError)
    if (nextTitleError || nextDueDateError || nextEstimateError) return

    setSubmitting(true)
    setRequestError(undefined)
    setServerError(undefined)
    try {
      const values: TaskDraft = {
        title,
        description: draft.description.trim() || null,
        status: draft.status,
        priority: draft.priority,
        startDate: draft.startDate || null,
        dueDate: draft.dueDate || null,
        estimatedMinutes: estimate,
      }
      const task =
        originalTask && currentTask
          ? await api.updateTask(
              currentTask,
              taskDraftChanges(toTaskDraft(originalTask), values),
            )
          : await api.createTask(workspace.id, project.id, {
              ...values,
              parentTaskId,
            })
      if (!saveTask(task)) {
        setRequestError(
          'The server returned a task outside the current project.',
        )
        return
      }
      navigate(`${tasksPath}/${encodeURIComponent(task.id)}`, {
        replace: true,
        state: {
          success: originalTask
            ? 'Task updated.'
            : parentTaskId
              ? 'Subtask created.'
              : 'Task created.',
        },
      })
    } catch (reason: unknown) {
      setServerError(reason)
      if (reason instanceof ApiError && reason.status === 409) {
        setConflict(true)
        setRequestError(
          'This task changed. Reload its current version before saving again. Your edits will be kept.',
        )
      } else if (reason instanceof ApiError && reason.status === 403) {
        setRequestError('You no longer have permission to save tasks.')
        setDisabled(true)
      } else if (reason instanceof ApiError && reason.status === 404) {
        const workspaces = await refreshWorkspaces().catch(() => undefined)
        if (
          workspaces &&
          !workspaces.some((item) => item.id === workspace.id)
        ) {
          navigate('/app', { replace: true })
        } else {
          setRequestError('This project is no longer available.')
          setDisabled(true)
        }
      } else if (!(reason instanceof ApiError && reason.errors)) {
        setRequestError(
          taskActionError(
            reason,
            'Unable to save this task. Please try again.',
          ),
        )
      } else if (reason.errors.parentTaskId?.length) {
        setRequestError(reason.errors.parentTaskId[0])
      }
    } finally {
      setSubmitting(false)
    }
  }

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
          <Dialog.Popup className="td-task-modal__dialog" aria-modal="true">
            <header className="td-task-panel__header">
              <Dialog.Title>{formTitle}</Dialog.Title>
              <Dialog.Close
                render={
                  <Button size="small" variant="ghost" disabled={isBusy} />
                }
              >
                Close
              </Dialog.Close>
            </header>

            {!allowed ? (
              <Alert
                variant="warning"
                role="alert"
                title="Task form unavailable"
              >
                You do not have permission to manage tasks in this workspace.
              </Alert>
            ) : (
              <form className="td-task-form" onSubmit={submit}>
                {requestError && (
                  <Alert variant="error" role="alert">
                    {requestError}
                  </Alert>
                )}
                {hasConflict && (
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    loading={reloading}
                    onClick={() => void reloadTask()}
                  >
                    Reload latest version
                  </Button>
                )}
                <FormField
                  label="Title"
                  required
                  error={titleError ?? taskFieldError(serverError, 'title')}
                >
                  {(props) => (
                    <Input
                      {...props}
                      autoFocus
                      disabled={submitting || disabled}
                      maxLength={TASK_TITLE_MAX_LENGTH + 1}
                      value={draft.title}
                      onChange={(event) =>
                        updateDraft('title', event.target.value)
                      }
                    />
                  )}
                </FormField>

                <FormField
                  label="Description"
                  error={taskFieldError(serverError, 'description')}
                >
                  {(props) => (
                    <textarea
                      {...props}
                      className="td-task-form__control td-task-form__textarea"
                      disabled={submitting || disabled}
                      rows={4}
                      value={draft.description}
                      onChange={(event) =>
                        updateDraft('description', event.target.value)
                      }
                    />
                  )}
                </FormField>

                <div className="td-task-form__row">
                  <FormField
                    label="Status"
                    error={taskFieldError(serverError, 'status')}
                  >
                    {(props) => (
                      <Select
                        {...props}
                        options={STATUS_OPTIONS}
                        disabled={submitting || disabled}
                        value={draft.status}
                        onValueChange={(value) =>
                          updateDraft('status', value as TaskStatus)
                        }
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Priority"
                    error={taskFieldError(serverError, 'priority')}
                  >
                    {(props) => (
                      <Select
                        {...props}
                        options={PRIORITY_OPTIONS}
                        disabled={submitting || disabled}
                        value={draft.priority}
                        onValueChange={(value) =>
                          updateDraft('priority', value as TaskPriority)
                        }
                      />
                    )}
                  </FormField>
                </div>

                <div className="td-task-form__row">
                  <FormField
                    label="Start date"
                    error={taskFieldError(serverError, 'startDate')}
                  >
                    {(props) => (
                      <Input
                        {...props}
                        type="date"
                        disabled={submitting || disabled}
                        value={draft.startDate}
                        onChange={(event) =>
                          updateDraft('startDate', event.target.value)
                        }
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Due date"
                    error={
                      dueDateError ?? taskFieldError(serverError, 'dueDate')
                    }
                  >
                    {(props) => (
                      <Input
                        {...props}
                        type="date"
                        disabled={submitting || disabled}
                        value={draft.dueDate}
                        onChange={(event) =>
                          updateDraft('dueDate', event.target.value)
                        }
                      />
                    )}
                  </FormField>
                </div>

                <FormField
                  label="Estimate (minutes)"
                  error={
                    estimateError ??
                    taskFieldError(serverError, 'estimatedMinutes')
                  }
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      disabled={submitting || disabled}
                      value={draft.estimatedMinutes}
                      onChange={(event) =>
                        updateDraft('estimatedMinutes', event.target.value)
                      }
                    />
                  )}
                </FormField>

                <div className="td-task-form__actions">
                  <Button
                    type="submit"
                    loading={submitting}
                    disabled={disabled || hasConflict || reloading}
                  >
                    {originalTask
                      ? 'Save changes'
                      : parentTaskId
                        ? 'Create subtask'
                        : 'Create task'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={close}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

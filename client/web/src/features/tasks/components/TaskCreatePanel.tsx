import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  createTaskApi,
  type TaskPriority,
  type TaskStatus,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, FormField, Input, Select } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { useTaskListRoute } from '../routes/task-route-context'
import { taskFieldError } from '../task-errors'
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
  const navigate = useNavigate()
  const { workspace, project, addTask } = useTaskListRoute()
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createTaskApi(client), [client])
  const [params] = useSearchParams()
  const [draft, setDraft] = useState<FormDraft>(() => {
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
  const allowed = canManageTasks(workspace.role)

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) navigate(tasksPath)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [navigate, submitting, tasksPath])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  function close() {
    navigate(tasksPath)
  }

  function updateDraft<K extends keyof FormDraft>(key: K, value: FormDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setRequestError(undefined)
    setServerError(undefined)
    if (key === 'title') setTitleError(undefined)
    if (key === 'startDate' || key === 'dueDate') setDueDateError(undefined)
    if (key === 'estimatedMinutes') setEstimateError(undefined)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting || disabled || !allowed) return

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
      const task = await api.createTask(workspace.id, project.id, {
        title,
        description: draft.description.trim() || null,
        status: draft.status,
        priority: draft.priority,
        startDate: draft.startDate || null,
        dueDate: draft.dueDate || null,
        estimatedMinutes: estimate,
      })
      if (!addTask(task)) {
        setRequestError(
          'The server returned a task outside the current project.',
        )
        return
      }
      navigate(`${tasksPath}/${encodeURIComponent(task.id)}`, {
        replace: true,
        state: { success: 'Task created.' },
      })
    } catch (reason: unknown) {
      setServerError(reason)
      if (reason instanceof ApiError && reason.status === 403) {
        setRequestError('You no longer have permission to create tasks.')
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
        setRequestError('Unable to create this task. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="td-task-modal"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) close()
      }}
    >
      <aside
        className="td-task-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-create-heading"
      >
        <header className="td-task-panel__header">
          <h2 id="task-create-heading">New task</h2>
          <Button size="small" variant="ghost" onClick={close}>
            Close
          </Button>
        </header>

        {!allowed ? (
          <Alert
            variant="warning"
            role="alert"
            title="Task creation unavailable"
          >
            You do not have permission to create tasks in this workspace.
          </Alert>
        ) : (
          <form className="td-task-form" onSubmit={submit}>
            {requestError && (
              <Alert variant="error" role="alert">
                {requestError}
              </Alert>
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
                  onChange={(event) => updateDraft('title', event.target.value)}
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
                error={dueDateError ?? taskFieldError(serverError, 'dueDate')}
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
                estimateError ?? taskFieldError(serverError, 'estimatedMinutes')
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
              <Button type="submit" loading={submitting} disabled={disabled}>
                Create task
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={close}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </aside>
    </div>
  )
}

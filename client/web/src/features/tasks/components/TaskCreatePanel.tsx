import { useAppToast } from '../../../app/useAppToast'
import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'
import {
  createTaskApi,
  type TaskDraft,
  type TaskPriority,
  type TaskType,
  type WorkTask,
} from '../../../api/task-api'
import { ApiError, useApiRuntime } from '../../../lib/api'
import { Alert, Button, FormField, Input, Select, Skeleton } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import {
  useTaskListRoute,
  type TaskListRouteContext,
} from '../routes/task-route-context'
import { isTaskKey, taskPath } from '../routes/task-path'
import { projectPath } from '../../projects/project-path'
import { taskActionError, taskFieldError } from '../task-errors'
import { taskDraftChanges, toTaskDraft } from '../task-draft'
import { canManageTasks } from '../task-permissions'
import { TaskPrioritySelect } from './TaskPriority'
import { TaskTypeLabel, TaskTypeSelect } from './TaskIdentity'
import { TaskRichTextEditor } from './TaskRichTextEditor'

const TASK_TITLE_MAX_LENGTH = 300

type FormDraft = {
  title: string
  type: TaskType
  description: string
  statusId: string | null
  priority: TaskPriority
  startDate: string
  dueDate: string
  estimatedMinutes: string
}

const initialDraft: FormDraft = {
  title: '',
  type: 'task',
  description: '',
  statusId: null,
  priority: 'none',
  startDate: '',
  dueDate: '',
  estimatedMinutes: '',
}

export function TaskCreatePanel() {
  return <TaskFormPanel />
}

export function ContextualTaskCreatePanel({
  context,
  sprintId,
  parentId,
  onFinish,
  onBusyChange,
}: {
  context: TaskListRouteContext
  sprintId?: string
  parentId?: string
  onFinish: (savedTask?: WorkTask) => void
  onBusyChange: (isBusy: boolean) => void
}) {
  return (
    <TaskFormPanel
      context={context}
      sprintId={sprintId}
      parentId={parentId}
      embedded={{ onFinish, onBusyChange }}
    />
  )
}

export function TaskEditPanel() {
  const { taskId } = useParams()
  const { workspace, project, tasks, loadError } = useTaskListRoute()
  if (taskId && isTaskKey(taskId)) {
    const task = tasks?.find(({ key }) => key === taskId.toUpperCase())
    if (task) return <TaskFormPanel key={task.id} originalTask={task} />
    if (tasks || loadError) {
      return (
        <Alert variant="error" title="Task unavailable">
          {loadError ?? 'This task is unavailable in the current project.'}
        </Alert>
      )
    }
    return <Skeleton label="Loading task" layout="form" />
  }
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
  const location = useLocation()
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

  if (task)
    return (
      <Navigate
        replace
        to={{
          pathname: `${taskPath(task)}/edit`,
          search: location.search,
          hash: location.hash,
        }}
      />
    )
  if (!error) return <Skeleton label="Loading task" layout="form" />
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

export function TaskPreviewEditForm({
  task,
  context,
  onFinish,
  onBusyChange,
}: {
  task: WorkTask
  context: TaskListRouteContext
  onFinish: (savedTask?: WorkTask) => void
  onBusyChange: (isBusy: boolean) => void
}) {
  return (
    <TaskFormPanel
      originalTask={task}
      context={context}
      embedded={{ onFinish, onBusyChange }}
    />
  )
}

function TaskFormPanel({
  originalTask: initialTask,
  embedded,
  context,
  sprintId,
  parentId,
}: {
  originalTask?: WorkTask
  context?: TaskListRouteContext
  sprintId?: string
  parentId?: string
  embedded?: {
    onFinish: (savedTask?: WorkTask) => void
    onBusyChange: (isBusy: boolean) => void
  }
}) {
  const [originalTask] = useState(initialTask)
  const notify = useAppToast()
  const navigate = useNavigate()
  const route = useTaskListRoute()
  const {
    workspace,
    project,
    tasks,
    statuses,
    saveTask,
    boardSprintId,
    boardCreationBlocked,
  } = context ?? route
  const { client } = useApiRuntime()
  const { refreshWorkspaces } = useWorkspaces()
  const api = useMemo(() => createTaskApi(client), [client])
  const [params] = useSearchParams()
  const parentTaskId =
    parentId ??
    (originalTask || context ? undefined : params.get('parent') || undefined)
  const [currentTask, setCurrentTask] = useState(originalTask)
  const [hasConflict, setConflict] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [draft, setDraft] = useState<FormDraft>(() => {
    if (originalTask)
      return {
        title: originalTask.title,
        type: originalTask.type,
        description: originalTask.description ?? '',
        statusId: originalTask.status.id,
        priority: originalTask.priority,
        startDate: originalTask.startDate ?? '',
        dueDate: originalTask.dueDate ?? '',
        estimatedMinutes: originalTask.estimatedMinutes?.toString() ?? '',
      }
    return {
      ...initialDraft,
      type: parentTaskId ? 'subtask' : 'task',
      statusId: context ? null : params.get('statusId'),
    }
  })
  const [submitting, setSubmitting] = useState(false)
  const [disabled, setDisabled] = useState(false)
  const [requestError, setRequestError] = useState<string>()
  const [serverError, setServerError] = useState<unknown>()
  const [titleError, setTitleError] = useState<string>()
  const [dueDateError, setDueDateError] = useState<string>()
  const [estimateError, setEstimateError] = useState<string>()
  const tasksPath = `${projectPath(workspace.id, project.key)}/tasks`
  const parentTask = tasks?.find(({ id }) => id === parentTaskId)
  const returnTask = originalTask ?? parentTask
  const returnPath = returnTask
    ? taskPath(returnTask)
    : parentTaskId
      ? `${tasksPath}/${encodeURIComponent(parentTaskId)}`
      : tasksPath
  const boardScope = params.get('boardScope')
  const boardSearch = boardScope
    ? `?boardScope=${encodeURIComponent(boardScope)}`
    : ''
  const isBusy = submitting || reloading
  const allowed =
    canManageTasks(workspace.role) &&
    (!!originalTask || !!parentTaskId || !boardCreationBlocked)
  const formTitle = originalTask
    ? 'Edit task'
    : parentTaskId
      ? 'New subtask'
      : 'New task'

  function close() {
    if (isBusy) return
    if (embedded) embedded.onFinish()
    else
      navigate({ pathname: returnPath, search: boardSearch }, { replace: true })
  }

  async function reloadTask() {
    if (!originalTask || isBusy) return
    setReloading(true)
    embedded?.onBusyChange(true)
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
      embedded?.onBusyChange(false)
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
    embedded?.onBusyChange(true)
    setRequestError(undefined)
    setServerError(undefined)
    try {
      const values: TaskDraft = {
        title,
        type: draft.type,
        description: draft.description.trim() || null,
        statusId: draft.statusId,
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
              sprintId: parentTaskId ? undefined : (sprintId ?? boardSprintId),
            })
      if (!saveTask(task)) {
        notify(
          'The server returned a task outside the current project.',
          'error',
        )
        return
      }
      notify(
        originalTask
          ? 'Task updated.'
          : parentTaskId
            ? 'Subtask created.'
            : 'Task created.',
        'success',
      )
      if (embedded) {
        embedded.onFinish(task)
        return
      }
      navigate(
        { pathname: taskPath(task), search: boardSearch },
        {
          replace: true,
        },
      )
    } catch (reason: unknown) {
      setServerError(reason)
      if (reason instanceof ApiError && reason.status === 409) {
        notify(taskActionError(reason, 'This task changed.'), 'warning')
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
          notify('This workspace is no longer available.', 'error')
          navigate('/app', { replace: true })
        } else {
          setRequestError('This project is no longer available.')
          setDisabled(true)
        }
      } else if (reason instanceof ApiError && reason.errors) {
        setRequestError(
          taskFieldError(reason, 'parentTaskId') ??
            taskFieldError(reason, 'sprintId'),
        )
      } else {
        notify(
          taskActionError(
            reason,
            'Unable to save this task. Please try again.',
          ),
          'error',
        )
      }
    } finally {
      setSubmitting(false)
      embedded?.onBusyChange(false)
    }
  }

  const form = !allowed ? (
    <Alert variant="warning" role="alert" title="Task form unavailable">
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
            onChange={(event) => updateDraft('title', event.target.value)}
          />
        )}
      </FormField>

      <FormField label="Type" error={taskFieldError(serverError, 'type')}>
        {(props) =>
          draft.type === 'subtask' ? (
            <TaskTypeLabel type="subtask" />
          ) : (
            <TaskTypeSelect
              {...props}
              value={draft.type}
              disabled={submitting || disabled}
              onValueChange={(type) => updateDraft('type', type as TaskType)}
            />
          )
        }
      </FormField>

      <FormField
        label="Description"
        error={taskFieldError(serverError, 'description')}
      >
        {(props) => (
          <TaskRichTextEditor
            {...props}
            label="Description"
            placeholder="Write a description"
            disabled={submitting || disabled}
            value={draft.description}
            onChange={(value) => updateDraft('description', value)}
          />
        )}
      </FormField>

      <div className="td-task-form__row">
        <FormField
          label="Status"
          error={taskFieldError(serverError, 'statusId')}
        >
          {(props) => (
            <Select
              {...props}
              options={(statuses ?? []).map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              disabled={submitting || disabled || !statuses}
              value={
                draft.statusId ??
                statuses?.find((status) => status.isDefault)?.id ??
                ''
              }
              onValueChange={(value) => updateDraft('statusId', value)}
            />
          )}
        </FormField>
        <FormField
          label="Priority"
          error={taskFieldError(serverError, 'priority')}
        >
          {(props) => (
            <TaskPrioritySelect
              {...props}
              disabled={submitting || disabled}
              value={draft.priority}
              onValueChange={(priority) => updateDraft('priority', priority)}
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
              onChange={(event) => updateDraft('startDate', event.target.value)}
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
              onChange={(event) => updateDraft('dueDate', event.target.value)}
            />
          )}
        </FormField>
      </div>

      <FormField
        label="Estimate (minutes)"
        error={estimateError ?? taskFieldError(serverError, 'estimatedMinutes')}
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
  )

  if (embedded) return form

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
            {form}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type {
  projectSprintApi,
  CompletionPreview,
  Sprint,
  SprintDraft,
  SprintSnapshotItem,
} from '../../../api/project-sprint-api'
import type { WorkTask } from '../../../api/task-api'
import { Alert, Button, FormField, Input, Skeleton } from '../../../ui'
import { taskPath } from '../../tasks/routes/task-path'
import { sprintRequestError } from '../sprint-errors'

export function SprintForm({
  sprint,
  disabled,
  onSave,
}: {
  sprint?: Sprint
  disabled: boolean
  onSave: (draft: SprintDraft) => Promise<void>
}) {
  const [name, setName] = useState(sprint?.name ?? '')
  const [goal, setGoal] = useState(sprint?.goal ?? '')
  const [startDate, setStartDate] = useState(sprint?.startDate ?? '')
  const [endDate, setEndDate] = useState(sprint?.endDate ?? '')
  const [validated, setValidated] = useState(false)
  const nameError = !name.trim() ? 'Enter a sprint name.' : undefined
  const dateError =
    startDate && endDate && endDate < startDate
      ? 'End date must be on or after the start date.'
      : undefined
  function submit(event: FormEvent) {
    event.preventDefault()
    setValidated(true)
    if (disabled || nameError || dateError) return
    void onSave({
      name: name.trim(),
      goal: goal.trim() || null,
      startDate: startDate || null,
      endDate: endDate || null,
    })
  }
  return (
    <form className="td-backlog__form" onSubmit={submit}>
      <FormField label="Sprint name" error={validated ? nameError : undefined}>
        {(inputProps) => (
          <Input
            {...inputProps}
            value={name}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </FormField>
      <label>
        Goal
        <textarea
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
        />
      </label>
      <div className="td-backlog__dates">
        <FormField label="Start date">
          {(inputProps) => (
            <Input
              {...inputProps}
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="End date" error={validated ? dateError : undefined}>
          {(inputProps) => (
            <Input
              {...inputProps}
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          )}
        </FormField>
      </div>
      <Button type="submit" disabled={disabled}>
        Save sprint
      </Button>
    </form>
  )
}

type SprintApi = ReturnType<typeof projectSprintApi>

export function Completion({
  api,
  sprint,
  drafts,
  tasks,
  disabled,
  revision,
  onComplete,
}: {
  api: SprintApi
  sprint: Sprint
  drafts: Sprint[]
  tasks: WorkTask[]
  disabled: boolean
  revision: number
  onComplete: (
    preview: CompletionPreview,
    destination: string | null,
  ) => Promise<void>
}) {
  const [destination, setDestination] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    revision: number
    attempt: number
    preview?: CompletionPreview
    error?: string
  }>()
  const id = sprint.id
  useEffect(() => {
    const controller = new AbortController()
    void api.preview(id, controller.signal).then(
      (preview) => {
        if (!controller.signal.aborted)
          setResult({ revision, attempt, preview })
      },
      (reason: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            revision,
            attempt,
            error: sprintRequestError(
              reason,
              'Could not load the completion preview.',
            ),
          })
      },
    )
    return () => controller.abort()
  }, [api, id, revision, attempt])
  const current =
    result?.revision === revision && result.attempt === attempt
      ? result
      : undefined
  const preview = current?.preview
  if (current?.error)
    return (
      <Alert variant="error" role="alert">
        <p>{current.error}</p>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => setAttempt(attempt + 1)}
        >
          Reload preview
        </Button>
      </Alert>
    )
  if (!preview) return <Skeleton label="Loading completion preview" />
  const validDestination =
    !destination || drafts.some(({ id }) => id === destination)
  return (
    <div className="td-backlog__form">
      <p>{sprint.name}</p>
      <p>
        {preview.finishedCount} done · {preview.unfinishedCount} unfinished ·{' '}
        {preview.carriedCount} to carry over
      </p>
      {preview.blockedParentIds.length > 0 && (
        <Alert variant="warning" role="alert">
          <p>
            Finish the open subtasks of these completed work items before
            closing the sprint.
          </p>
          <ul>
            {preview.blockedParentIds.map((id) => {
              const task = tasks.find((item) => item.id === id)
              return (
                <li key={id}>
                  {task ? (
                    <Link to={taskPath(task)}>
                      {task.key} {task.title}
                    </Link>
                  ) : (
                    id
                  )}
                </li>
              )
            })}
          </ul>
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => setAttempt(attempt + 1)}
          >
            Reload preview
          </Button>
        </Alert>
      )}
      {preview.carriedCount > 0 && (
        <label>
          Carry unfinished work to
          <select
            value={destination}
            disabled={disabled}
            onChange={(event) => setDestination(event.target.value)}
          >
            <option value="">Backlog</option>
            {!validDestination && (
              <option value={destination} disabled>
                Sprint no longer available
              </option>
            )}
            {drafts.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button
        disabled={
          disabled ||
          preview.blockedParentIds.length > 0 ||
          (preview.carriedCount > 0 && !validDestination)
        }
        onClick={() =>
          void onComplete(
            preview,
            preview.carriedCount > 0 ? destination || null : null,
          )
        }
      >
        Complete sprint
      </Button>
    </div>
  )
}

export function History({
  api,
  id,
  sprints,
}: {
  api: SprintApi
  id: string
  sprints: Sprint[]
}) {
  const [attempt, setAttempt] = useState(0)
  const [items, setItems] = useState<SprintSnapshotItem[]>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const controller = new AbortController()
    void api.snapshot(id, controller.signal).then(
      (snapshot) => {
        if (!controller.signal.aborted) setItems(snapshot)
      },
      (reason: unknown) => {
        if (!controller.signal.aborted)
          setError(sprintRequestError(reason, 'Could not load sprint history.'))
      },
    )
    return () => controller.abort()
  }, [api, id, attempt])
  if (error)
    return (
      <Alert variant="error" role="alert">
        <p>{error}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setError(undefined)
            setAttempt(attempt + 1)
          }}
        >
          Reload history
        </Button>
      </Alert>
    )
  if (!items) return <Skeleton label="Loading sprint history" />
  if (!items.length) return <p>No work items were recorded in this sprint.</p>
  return (
    <ul className="td-backlog__items">
      {items.map((item) => (
        <li key={item.taskId}>
          <span>
            <small>{item.key}</small> {item.title}
          </span>
          <span>{item.statusName}</span>
          {item.carried && (
            <span>
              Carried to{' '}
              {item.destinationSprintId
                ? (sprints.find(({ id }) => id === item.destinationSprintId)
                    ?.name ?? 'another sprint')
                : 'Backlog'}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

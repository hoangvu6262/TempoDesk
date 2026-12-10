import { Dialog } from '@base-ui/react/dialog'
import { IconCalendarEvent, IconLink, IconX } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import type {
  WorkSession,
  WorkSessionDraft,
  WorkSessionStatus,
} from '../../../api/work-session-api'
import type { WorkTask } from '../../../api/task-api'
import { ApiError } from '../../../lib/api'
import {
  Alert,
  Button,
  FormField,
  Input,
  IconButton,
  SearchSelect,
  Select,
  type SelectOption,
} from '../../../ui'
import { localDateTime, overlaps, parseLocalDateTime } from '../calendar-dates'
import { projectFieldError, projectRequestError } from '../project-errors'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'
import { AssigneeSelect } from '../../tasks/components/AssigneeSelect'

type Props = {
  workspaceId: string
  session: WorkSession | null
  initialTaskId?: string
  task?: WorkTask
  sessions: WorkSession[]
  tasks: SelectOption[]
  assignees: SelectOption[]
  defaultAssignee: string
  defaultDay: Date
  selection?: { start: Date; end: Date }
  timeZone: string
  trigger: HTMLElement
  onClose(): void
  onSave(
    taskId: string,
    draft: WorkSessionDraft,
    version?: number,
    copy?: boolean,
  ): Promise<void>
  onReload(): Promise<WorkSession[]>
  onRemove(version: number): Promise<void>
}

type Conflict =
  { status: 'stale' | 'missing' } | { status: 'review'; updated: WorkSession }
type Errors = Partial<Record<'taskId' | keyof WorkSessionDraft, string>>
const statusOptions = [
  { value: 'planned', label: 'Planned' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

export function WorkSessionDialog({
  workspaceId,
  session,
  initialTaskId,
  task,
  sessions,
  tasks,
  assignees,
  defaultAssignee,
  defaultDay,
  selection,
  timeZone,
  trigger,
  onClose,
  onSave,
  onReload,
  onRemove,
}: Props) {
  function defaultTime(hour: number) {
    const date = new Date(defaultDay)
    date.setHours(hour, 0, 0, 0)
    return localDateTime(date)
  }

  const [taskId, setTaskId] = useState(session?.taskId ?? initialTaskId ?? '')
  const [assignedUserIds, setAssignees] = useState(
    session?.assignedUserIds ?? (defaultAssignee ? [defaultAssignee] : []),
  )
  const [estimate, setEstimate] = useState(
    session?.estimatedMinutes?.toString() ?? '',
  )
  const [status, setStatus] = useState<WorkSessionStatus>(
    session?.status ?? 'planned',
  )
  const [copy, setCopy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [start, setStart] = useState(() =>
    session
      ? localDateTime(new Date(session.plannedStart))
      : selection
        ? localDateTime(selection.start)
        : defaultTime(9),
  )
  const [end, setEnd] = useState(() =>
    session
      ? localDateTime(new Date(session.plannedEnd))
      : selection
        ? localDateTime(selection.end)
        : defaultTime(10),
  )
  const [version, setVersion] = useState(session?.rowVersion)
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [conflict, setConflict] = useState<Conflict>()
  const busy = saving || reloading
  const parsedStart = parseLocalDateTime(start, session?.plannedStart)
  const parsedEnd = parseLocalDateTime(end, session?.plannedEnd)
  const hasOverlap =
    parsedStart &&
    parsedEnd &&
    parsedEnd > parsedStart &&
    sessions.some(
      (item) =>
        (copy || item.id !== session?.id) &&
        item.assignedUserIds.some((id) => assignedUserIds.includes(id)) &&
        overlaps(
          +parsedStart,
          +parsedEnd,
          Date.parse(item.plannedStart),
          Date.parse(item.plannedEnd),
        ),
    )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || conflict || confirmRemove) return
    const fields: Errors = {}
    if (!taskId) fields.taskId = 'Choose a task.'
    if (
      !assignedUserIds.length ||
      assignedUserIds.some((id) => !assignees.some(({ value }) => value === id))
    )
      fields.assignedUserIds = 'Choose active members.'
    const estimatedMinutes = estimate === '' ? null : Number(estimate)
    if (
      estimatedMinutes !== null &&
      (!Number.isInteger(estimatedMinutes) ||
        estimatedMinutes <= 0 ||
        estimatedMinutes > 2_147_483_647)
    )
      fields.estimatedMinutes = 'Enter a positive estimate in minutes.'
    if (!parsedStart) fields.plannedStart = 'Enter a valid local start time.'
    if (!parsedEnd) fields.plannedEnd = 'Enter a valid local end time.'
    else if (parsedStart && parsedEnd <= parsedStart)
      fields.plannedEnd = 'End time must be after start time.'
    setErrors(fields)
    setError(undefined)
    if (Object.keys(fields).length || !parsedStart || !parsedEnd) return

    setSaving(true)
    try {
      await onSave(
        taskId,
        {
          assignedUserIds,
          estimatedMinutes,
          status,
          plannedStart: parsedStart.toISOString(),
          plannedEnd: parsedEnd.toISOString(),
        },
        version,
        copy,
      )
    } catch (reason) {
      if (session && reason instanceof ApiError && reason.status === 409) {
        setConflict({ status: 'stale' })
      } else {
        const fields = {
          taskId: projectFieldError(reason, 'taskId'),
          assignedUserIds: projectFieldError(reason, 'assignedUserIds'),
          estimatedMinutes: projectFieldError(reason, 'estimatedMinutes'),
          status: projectFieldError(reason, 'status'),
          plannedStart: projectFieldError(reason, 'plannedStart'),
          plannedEnd: projectFieldError(reason, 'plannedEnd'),
        }
        setErrors(fields)
        if (!Object.values(fields).some(Boolean))
          setError(
            projectRequestError(reason, 'Could not save the work session.'),
          )
      }
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (version === undefined || busy || conflict) return
    setSaving(true)
    setError(undefined)
    try {
      await onRemove(version)
    } catch (reason) {
      setConfirmRemove(false)
      if (reason instanceof ApiError && reason.status === 409)
        setConflict({ status: 'stale' })
      else
        setError(
          projectRequestError(reason, 'Could not remove the work session.'),
        )
    } finally {
      setSaving(false)
    }
  }

  async function reload() {
    if (!session || busy) return
    setReloading(true)
    setError(undefined)
    try {
      const updated = (await onReload()).find(({ id }) => id === session.id)
      setConflict(
        updated ? { status: 'review', updated } : { status: 'missing' },
      )
    } catch {
      setError('Could not reload the week. Try again.')
    } finally {
      setReloading(false)
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-template-dialog__backdrop" />
        <Dialog.Viewport className="td-project-modal td-template-dialog__viewport">
          <Dialog.Popup
            className="td-project-modal__dialog td-work-session-dialog"
            finalFocus={() => trigger}
          >
            <header className="td-project-modal__header td-work-session-dialog__header">
              <span
                className="td-work-session-dialog__badge"
                aria-hidden="true"
              >
                <IconCalendarEvent />
              </span>
              <Dialog.Title>
                {copy ? 'Duplicate work session' : 'Work session'}
              </Dialog.Title>
              <IconButton
                aria-label="Close"
                size="small"
                disabled={busy}
                onClick={onClose}
              >
                <IconX />
              </IconButton>
            </header>
            <form
              className="td-project-form td-work-session-dialog__form"
              noValidate
              onSubmit={(event) => void submit(event)}
            >
              {session ? (
                <div className="td-work-session-dialog__task">
                  <strong>
                    {tasks.find(({ value }) => value === taskId)?.label ??
                      'Work item unavailable'}
                  </strong>
                  {task && (
                    <TaskPreviewLink
                      task={task}
                      onClick={onClose}
                      className="td-work-session-dialog__task-link"
                      aria-label="Open task"
                      title="Open task"
                    >
                      <IconLink aria-hidden="true" />
                    </TaskPreviewLink>
                  )}
                </div>
              ) : (
                <FormField label="Task" required error={errors.taskId}>
                  {(props) => (
                    <SearchSelect
                      {...props}
                      options={tasks}
                      value={taskId}
                      disabled={busy}
                      onValueChange={setTaskId}
                    />
                  )}
                </FormField>
              )}
              <div className="td-form-field td-work-session-assignee-field">
                <span className="td-form-field__label">Assignees</span>
                <AssigneeSelect
                  workspaceId={workspaceId}
                  members={assignees.map(({ value, label }) => ({
                    userId: value,
                    email: label,
                  }))}
                  selected={assignedUserIds.map((id) => ({
                    userId: id,
                    email:
                      assignees.find(({ value }) => value === id)?.label ??
                      'Unavailable member',
                  }))}
                  disabled={busy}
                  onChange={setAssignees}
                />
                {errors.assignedUserIds && (
                  <span className="td-form-field__error" role="alert">
                    {errors.assignedUserIds}
                  </span>
                )}
              </div>
              <div className="td-work-session-dialog__timing">
                <div className="td-work-session-dialog__row">
                  <FormField
                    label="Start time"
                    required
                    error={errors.plannedStart}
                  >
                    {(props) => (
                      <Input
                        {...props}
                        type="datetime-local"
                        step="any"
                        value={start}
                        disabled={busy}
                        onChange={(event) => setStart(event.target.value)}
                      />
                    )}
                  </FormField>
                  <FormField
                    label="End time"
                    required
                    error={errors.plannedEnd}
                  >
                    {(props) => (
                      <Input
                        {...props}
                        type="datetime-local"
                        step="any"
                        value={end}
                        disabled={busy}
                        onChange={(event) => setEnd(event.target.value)}
                      />
                    )}
                  </FormField>
                </div>
                <span className="td-work-session-dialog__timezone">
                  {timeZone}
                </span>
              </div>
              <div className="td-work-session-dialog__row">
                <FormField
                  label="Estimate (minutes)"
                  error={errors.estimatedMinutes}
                >
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      min={1}
                      step={1}
                      value={estimate}
                      disabled={busy}
                      onChange={(event) => setEstimate(event.target.value)}
                    />
                  )}
                </FormField>
                <FormField label="Session status" error={errors.status}>
                  {(props) => (
                    <Select
                      {...props}
                      options={statusOptions}
                      value={status}
                      disabled={busy}
                      onValueChange={(value) => {
                        const option = statusOptions.find(
                          (item) => item.value === value,
                        )
                        if (option) setStatus(option.value)
                      }}
                    />
                  )}
                </FormField>
              </div>
              {hasOverlap && (
                <Alert variant="warning">
                  This assignee has an overlapping session.
                </Alert>
              )}
              {error && (
                <Alert variant="error" role="alert">
                  {error}
                </Alert>
              )}
              {conflict?.status === 'stale' && (
                <Alert variant="warning" role="alert">
                  <p>This session changed while you were editing.</p>
                  <Button
                    size="small"
                    variant="secondary"
                    loading={reloading}
                    onClick={() => void reload()}
                  >
                    Reload week
                  </Button>
                </Alert>
              )}
              {conflict?.status === 'missing' && (
                <Alert variant="warning" role="alert">
                  The session is no longer in this week.
                </Alert>
              )}
              {conflict?.status === 'review' && (
                <Alert variant="warning" role="alert">
                  <p>
                    Current session:{' '}
                    {localDateTime(
                      new Date(conflict.updated.plannedStart),
                    ).replace('T', ' ')}{' '}
                    to{' '}
                    {localDateTime(
                      new Date(conflict.updated.plannedEnd),
                    ).replace('T', ' ')}{' '}
                    (
                    {conflict.updated.assignedUserIds
                      .map(
                        (id) =>
                          assignees.find(({ value }) => value === id)?.label ??
                          'Unavailable member',
                      )
                      .join(', ')}
                    ).
                  </p>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => {
                      setVersion(conflict.updated.rowVersion)
                      setConflict(undefined)
                    }}
                  >
                    Use updated version
                  </Button>
                </Alert>
              )}
              <footer className="td-work-session-dialog__footer">
                {session &&
                  !copy &&
                  !conflict &&
                  (confirmRemove ? (
                    <Alert
                      variant="warning"
                      title="Remove this session from the calendar?"
                    >
                      <p>
                        The task and its other sessions will stay on the
                        project.
                      </p>
                      <div className="td-project-form__actions">
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => setConfirmRemove(false)}
                        >
                          Keep session
                        </Button>
                        <Button
                          size="small"
                          variant="danger"
                          loading={saving}
                          onClick={() => void remove()}
                        >
                          Confirm removal
                        </Button>
                      </div>
                    </Alert>
                  ) : (
                    <div className="td-project-form__actions">
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setCopy(true)
                          setStatus('planned')
                          setErrors({})
                          setError(undefined)
                        }}
                      >
                        Duplicate
                      </Button>
                      <Button
                        size="small"
                        variant="ghost"
                        className="td-work-session-dialog__remove"
                        disabled={busy}
                        onClick={() => setConfirmRemove(true)}
                      >
                        Remove from calendar
                      </Button>
                    </div>
                  ))}
                <div className="td-project-form__actions">
                  <Button variant="secondary" disabled={busy} onClick={onClose}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    loading={saving}
                    disabled={!!conflict || reloading || confirmRemove}
                  >
                    {copy ? 'Create copy' : 'Save session'}
                  </Button>
                </div>
              </footer>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

import { Dialog } from '@base-ui/react/dialog'
import { useState, type FormEvent } from 'react'
import type {
  WorkSession,
  WorkSessionDraft,
} from '../../../api/work-session-api'
import type { WorkTask } from '../../../api/task-api'
import { ApiError } from '../../../lib/api'
import {
  Alert,
  Button,
  FormField,
  Input,
  SearchSelect,
  Select,
  type SelectOption,
} from '../../../ui'
import { localDateTime, overlaps, parseLocalDateTime } from '../calendar-dates'
import { projectFieldError, projectRequestError } from '../project-errors'
import { TaskPreviewLink } from '../../tasks/components/TaskPreviewLink'

type Props = {
  session: WorkSession | null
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
  ): Promise<void>
  onReload(): Promise<WorkSession[]>
}

type Conflict =
  { status: 'stale' | 'missing' } | { status: 'review'; updated: WorkSession }
type Errors = Partial<Record<'taskId' | keyof WorkSessionDraft, string>>

export function WorkSessionDialog({
  session,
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
}: Props) {
  function defaultTime(hour: number) {
    const date = new Date(defaultDay)
    date.setHours(hour, 0, 0, 0)
    return localDateTime(date)
  }

  const [taskId, setTaskId] = useState(session?.taskId ?? '')
  const [assignedUserId, setAssignee] = useState(
    session?.assignedUserId ?? defaultAssignee,
  )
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
        item.id !== session?.id &&
        item.assignedUserId === assignedUserId &&
        overlaps(
          +parsedStart,
          +parsedEnd,
          Date.parse(item.plannedStart),
          Date.parse(item.plannedEnd),
        ),
    )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || conflict) return
    const fields: Errors = {}
    if (!taskId) fields.taskId = 'Choose a task.'
    if (!assignees.some(({ value }) => value === assignedUserId))
      fields.assignedUserId = 'Choose an active member.'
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
          assignedUserId,
          plannedStart: parsedStart.toISOString(),
          plannedEnd: parsedEnd.toISOString(),
        },
        version,
      )
    } catch (reason) {
      if (session && reason instanceof ApiError && reason.status === 409) {
        setConflict({ status: 'stale' })
      } else {
        const fields = {
          taskId: projectFieldError(reason, 'taskId'),
          assignedUserId: projectFieldError(reason, 'assignedUserId'),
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
            className="td-project-modal__dialog"
            finalFocus={() => trigger}
          >
            <header className="td-project-modal__header">
              <Dialog.Title>Work session</Dialog.Title>
              <Button
                variant="ghost"
                size="small"
                disabled={busy}
                onClick={onClose}
              >
                Close
              </Button>
            </header>
            <form
              className="td-project-form"
              noValidate
              onSubmit={(event) => void submit(event)}
            >
              {session ? (
                <p>
                  {tasks.find(({ value }) => value === taskId)?.label ??
                    'Work item unavailable'}
                  {task && (
                    <>
                      {' '}
                      ·{' '}
                      <TaskPreviewLink task={task} onClick={onClose}>
                        Open task
                      </TaskPreviewLink>
                    </>
                  )}
                </p>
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
              <FormField
                label="Assignee"
                required
                error={errors.assignedUserId}
              >
                {(props) => (
                  <Select
                    {...props}
                    options={assignees}
                    value={assignedUserId}
                    disabled={busy}
                    onValueChange={setAssignee}
                  />
                )}
              </FormField>
              <FormField
                label="Start time"
                description={timeZone}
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
              <FormField label="End time" required error={errors.plannedEnd}>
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
                    {assignees.find(
                      ({ value }) => value === conflict.updated.assignedUserId,
                    )?.label ?? 'Unavailable member'}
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
              <div className="td-project-form__actions">
                <Button variant="secondary" disabled={busy} onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  disabled={!!conflict || reloading}
                >
                  Save session
                </Button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

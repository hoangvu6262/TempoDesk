import { useEffect, useState, type FormEvent } from 'react'
import type { WorkTask } from '../../../api/task-api'
import type { WorkspaceMemberListItem } from '../../../api/workspace-api'
import { Alert, Button, Checkbox, Input, Spinner } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { taskActionError } from '../task-errors'

type TaskAssigneeEditorProps = {
  task: WorkTask
  disabled: boolean
  onSave: (userIds: string[]) => Promise<boolean>
}

export function TaskAssigneeEditor({
  task,
  disabled,
  onSave,
}: TaskAssigneeEditorProps) {
  const [isOpen, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [members, setMembers] = useState<WorkspaceMemberListItem[]>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const { api } = useWorkspaces()

  useEffect(() => {
    if (!isOpen) return
    let isCurrent = true
    void api.listMembers(task.workspaceId).then(
      (items) => {
        if (isCurrent) setMembers(items)
      },
      (reason: unknown) => {
        if (isCurrent)
          setError(taskActionError(reason, 'Unable to load workspace members.'))
      },
    )
    return () => {
      isCurrent = false
    }
  }, [api, attempt, isOpen, task.workspaceId])

  function open() {
    setMembers(undefined)
    setError(undefined)
    setSelected(task.assignees.map(({ userId }) => userId))
    setOpen(true)
  }

  function toggle(userId: string, isChecked: boolean) {
    setSelected((current) =>
      isChecked ? [...current, userId] : current.filter((id) => id !== userId),
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!members || disabled || error) return
    const active = members.filter(({ userId }) => selected.includes(userId))
    if (await onSave(active.map(({ userId }) => userId))) setOpen(false)
  }

  if (!isOpen)
    return (
      <Button size="small" variant="ghost" disabled={disabled} onClick={open}>
        Edit assignees
      </Button>
    )
  return (
    <form
      className="td-task-details__editor"
      onSubmit={(event) => void submit(event)}
    >
      {error ? (
        <>
          <Alert variant="error" role="alert">
            {error}
          </Alert>
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => {
              setError(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            Retry members
          </Button>
        </>
      ) : !members ? (
        <p role="status">
          <Spinner size="small" /> Loading members…
        </p>
      ) : (
        <fieldset disabled={disabled}>
          <legend>Assignees</legend>
          {members.map(({ userId, email }) => (
            <Checkbox
              key={userId}
              label={email}
              checked={selected.includes(userId)}
              onCheckedChange={(isChecked) => toggle(userId, isChecked)}
            />
          ))}
        </fieldset>
      )}
      <div className="td-task-form__actions">
        <Button
          size="small"
          type="submit"
          disabled={!members || !!error || disabled}
        >
          Save assignees
        </Button>
        <Button
          size="small"
          variant="ghost"
          disabled={disabled}
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function TaskLabelEditor({
  task,
  disabled,
  onSave,
}: {
  task: WorkTask
  disabled: boolean
  onSave: (names: string[]) => Promise<boolean>
}) {
  const [label, setLabel] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    const name = label.trim()
    if (disabled || !name) return
    if (await onSave([...task.labels.map((item) => item.name), name]))
      setLabel('')
  }
  return (
    <details className="td-task-details__label-editor">
      <summary>Edit labels</summary>
      {task.labels.length > 0 && (
        <div className="td-task-form__actions">
          {task.labels.map((item) => (
            <Button
              key={item.id}
              size="small"
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                void onSave(
                  task.labels
                    .filter(({ id }) => id !== item.id)
                    .map(({ name }) => name),
                )
              }
            >
              Remove {item.name}
            </Button>
          ))}
        </div>
      )}
      <form
        className="td-task-details__editor"
        onSubmit={(event) => void submit(event)}
      >
        <Input
          aria-label="Label name"
          placeholder="Label name"
          value={label}
          maxLength={100}
          disabled={disabled}
          onChange={(event) => setLabel(event.target.value)}
        />
        <Button
          size="small"
          variant="secondary"
          type="submit"
          disabled={disabled || !label.trim()}
        >
          Add label
        </Button>
      </form>
    </details>
  )
}

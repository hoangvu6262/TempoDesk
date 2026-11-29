import { useEffect, useState, type FormEvent } from 'react'
import type { WorkTask } from '../../../api/task-api'
import type { WorkspaceMemberListItem } from '../../../api/workspace-api'
import { Alert, Button, Checkbox, Input, Spinner } from '../../../ui'
import { useWorkspaces } from '../../workspaces/state/WorkspaceContext'
import { taskActionError } from '../task-errors'
import { TaskFieldPopover } from './TaskFieldPopover'
import { TaskPerson, TaskUnassignedLabel } from './TaskPerson'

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
  const [query, setQuery] = useState('')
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
    setQuery('')
    setOpen(true)
  }

  const selected = task.assignees.map(({ userId }) => userId)
  function toggle(userId: string, isChecked: boolean) {
    if (disabled || selected.includes(userId) === isChecked) return
    const next = isChecked
      ? [...selected, userId]
      : selected.filter((id) => id !== userId)
    void onSave(next)
  }

  const searchTerm = query.trim().toLowerCase()
  const visibleMembers = members?.filter(({ email }) =>
    email.toLowerCase().includes(searchTerm),
  )
  const displayValue =
    task.assignees.map(({ email }) => email).join(', ') || 'Unassigned'
  const [firstAssignee, ...otherAssignees] = task.assignees
  return (
    <TaskFieldPopover
      label="Edit assignees"
      value={displayValue}
      valueContent={
        firstAssignee ? (
          <>
            <TaskPerson email={firstAssignee.email} />
            {otherAssignees.length > 0 && (
              <span aria-hidden="true">+{otherAssignees.length}</span>
            )}
          </>
        ) : (
          <TaskUnassignedLabel />
        )
      }
      disabled={disabled}
      isOpen={isOpen}
      onOpenChange={(nextOpen) => {
        if (nextOpen) open()
        else if (!disabled) setOpen(false)
      }}
    >
      <div className="td-task-details__editor">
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
          <fieldset
            className="td-task-details__assignee-list"
            disabled={disabled}
          >
            <legend className="td-visually-hidden">Workspace members</legend>
            <Input
              aria-label="Search members"
              placeholder="Search members"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button
              size="small"
              variant="ghost"
              disabled={selected.length === 0}
              onClick={() => void onSave([])}
            >
              Unassigned
            </Button>
            {visibleMembers?.length === 0 && (
              <p role="status">No matching members</p>
            )}
            {visibleMembers?.map(({ userId, email }) => (
              <Checkbox
                key={userId}
                label={<TaskPerson email={email} />}
                checked={selected.includes(userId)}
                disabled={disabled}
                onCheckedChange={(isChecked) => toggle(userId, isChecked)}
              />
            ))}
          </fieldset>
        )}
      </div>
    </TaskFieldPopover>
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
  const [isOpen, setOpen] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    const name = label.trim()
    if (disabled || !name) return
    if (await onSave([...task.labels.map((item) => item.name), name]))
      setLabel('')
  }
  return (
    <TaskFieldPopover
      label="Edit labels"
      value={task.labels.map(({ name }) => name).join(', ') || 'No labels'}
      disabled={disabled}
      isOpen={isOpen}
      onOpenChange={(nextOpen) => {
        if (!disabled) setOpen(nextOpen)
      }}
    >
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
    </TaskFieldPopover>
  )
}

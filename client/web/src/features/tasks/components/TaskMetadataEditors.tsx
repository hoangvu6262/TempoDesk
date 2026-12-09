import { useState, type FormEvent } from 'react'
import type { WorkTask } from '../../../api/task-api'
import { Button, Input } from '../../../ui'
import { TaskFieldPopover } from './TaskFieldPopover'
import { AssigneeOptions, AssigneeSelect } from './AssigneeSelect'

type TaskAssigneeEditorProps = {
  task: WorkTask
  disabled: boolean
  onSave: (userIds: string[]) => Promise<unknown>
}

export function TaskAssigneeEditor({
  task,
  disabled,
  onSave,
}: TaskAssigneeEditorProps) {
  return (
    <AssigneeSelect
      workspaceId={task.workspaceId}
      selected={task.assignees}
      disabled={disabled}
      onChange={onSave}
    />
  )
}

export function TaskAssigneePicker({
  task,
  disabled,
  onSave,
}: TaskAssigneeEditorProps) {
  return (
    <AssigneeOptions
      workspaceId={task.workspaceId}
      selected={task.assignees}
      disabled={disabled}
      onChange={onSave}
    />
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

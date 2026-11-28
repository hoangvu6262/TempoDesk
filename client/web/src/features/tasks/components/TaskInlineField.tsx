import { useState, type FormEvent } from 'react'
import { Button, Input } from '../../../ui'

type TaskInlineFieldProps = {
  label: string
  displayValue: string
  value: string
  type: 'date' | 'number'
  disabled: boolean
  onSave: (value: string) => Promise<boolean>
}

export function TaskInlineField({
  label,
  displayValue,
  value,
  type,
  disabled,
  onSave,
}: TaskInlineFieldProps) {
  const [draft, setDraft] = useState<string>()
  const [isSubmitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (draft === undefined || disabled || isSubmitting) return
    if (draft === value) {
      setDraft(undefined)
      return
    }
    setSubmitting(true)
    try {
      if (await onSave(draft)) setDraft(undefined)
    } finally {
      setSubmitting(false)
    }
  }

  if (draft === undefined) {
    return (
      <Button
        size="small"
        className="td-task-details__inline-trigger"
        variant="ghost"
        aria-label={`Edit ${label.toLowerCase()}: ${displayValue}`}
        disabled={disabled}
        onClick={() => setDraft(value)}
      >
        {displayValue}
      </Button>
    )
  }
  return (
    <form
      className="td-task-details__editor"
      onSubmit={(event) => void submit(event)}
    >
      <Input
        aria-label={label}
        type={type}
        min={type === 'number' ? 1 : undefined}
        max={type === 'number' ? 2_147_483_647 : undefined}
        autoFocus
        disabled={isSubmitting}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="td-task-form__actions">
        <Button size="small" type="submit" disabled={disabled || isSubmitting}>
          Save
        </Button>
        <Button
          size="small"
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => setDraft(undefined)}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}

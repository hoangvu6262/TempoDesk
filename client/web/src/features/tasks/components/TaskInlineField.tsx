import { useState } from 'react'
import { Input } from '../../../ui'

type TaskInlineFieldProps = {
  label: string
  value: string
  type: 'date' | 'number'
  disabled: boolean
  onSave: (value: string) => Promise<boolean>
}

export function TaskInlineField({
  label,
  value,
  type,
  disabled,
  onSave,
}: TaskInlineFieldProps) {
  const [draft, setDraft] = useState<string>()
  const [isSubmitting, setSubmitting] = useState(false)

  async function commit(input: HTMLInputElement) {
    if (
      draft === undefined ||
      disabled ||
      isSubmitting ||
      !input.validity.valid
    )
      return
    const nextValue = input.value
    if (nextValue === value) {
      setDraft(undefined)
      return
    }
    setSubmitting(true)
    try {
      if (await onSave(nextValue)) setDraft(undefined)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Input
      className="td-task-details__field-trigger"
      aria-label={label}
      type={type}
      min={type === 'number' ? 1 : undefined}
      max={type === 'number' ? 2_147_483_647 : '9999-12-31'}
      placeholder={type === 'number' ? 'Not set' : undefined}
      disabled={disabled || isSubmitting}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={(event) => void commit(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key === 'Escape' && draft !== undefined) {
          event.preventDefault()
          event.stopPropagation()
          setDraft(undefined)
        }
      }}
    />
  )
}

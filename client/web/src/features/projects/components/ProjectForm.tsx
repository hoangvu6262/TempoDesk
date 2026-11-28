import { useState, type FormEvent } from 'react'
import type { ProjectDraft } from '../../../api/project-api'
import { Button, FormField, Input } from '../../../ui'

const PROJECT_NAME_MAX_LENGTH = 200

export type ProjectFormProps = {
  initialValue?: ProjectDraft
  nameError?: string
  descriptionError?: string
  requestError?: string
  submitting: boolean
  disabled?: boolean
  submitLabel: string
  onSubmit(draft: ProjectDraft): Promise<boolean>
  onCancel(): void
}

export function ProjectForm({
  initialValue = { name: '', description: '' },
  nameError,
  descriptionError,
  requestError,
  submitting,
  disabled = false,
  submitLabel,
  onSubmit,
  onCancel,
}: ProjectFormProps) {
  const [draft, setDraft] = useState(initialValue)
  const [clientNameError, setClientNameError] = useState<string>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const normalizedName = draft.name.trim()
    const nextError = !normalizedName
      ? 'Name is required.'
      : normalizedName.length > PROJECT_NAME_MAX_LENGTH
        ? 'Name is too long.'
        : undefined
    setClientNameError(nextError)
    if (nextError) return
    await onSubmit({ name: normalizedName, description: draft.description })
  }

  return (
    <form className="td-project-form" onSubmit={submit}>
      {requestError && (
        <div className="td-project-form__error" role="alert">
          {requestError}
        </div>
      )}
      <FormField
        label="Project name"
        error={clientNameError ?? nameError}
        required
      >
        {(props) => (
          <Input
            {...props}
            autoFocus
            disabled={submitting || disabled}
            maxLength={PROJECT_NAME_MAX_LENGTH + 1}
            value={draft.name}
            onChange={(event) => {
              setDraft((current) => ({ ...current, name: event.target.value }))
              setClientNameError(undefined)
            }}
          />
        )}
      </FormField>
      <FormField label="Description" error={descriptionError}>
        {(props) => (
          <textarea
            {...props}
            className="td-project-form__textarea"
            disabled={submitting || disabled}
            rows={5}
            value={draft.description}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />
        )}
      </FormField>
      <div className="td-project-form__actions">
        <Button type="submit" loading={submitting} disabled={disabled}>
          {submitLabel}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}

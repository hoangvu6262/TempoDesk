import { useState, type FormEvent, type ReactNode } from 'react'
import type { ProjectDraft } from '../../../api/project-api'
import { Button, FormField, Input } from '../../../ui'

const PROJECT_NAME_MAX_LENGTH = 200
const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,7}$/

function suggestProjectKey(name: string) {
  const words = name
    .replace(/[Đđ]/g, 'D')
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
  const initials = words
    .filter((word) => /^[A-Z]/.test(word))
    .slice(0, 4)
    .map((word) => word[0])
    .join('')
  if (initials.length >= 2) return initials
  const fallback = words.join('').replace(/^\d+/, '').slice(0, 4)
  return fallback.length >= 2 ? fallback : 'PR'
}

export type ProjectFormProps = {
  children?: ReactNode
  initialValue?: ProjectDraft
  nameError?: string
  keyError?: string
  projectKey?: string
  descriptionError?: string
  submitting: boolean
  disabled?: boolean
  submitLabel: string
  onSubmit(draft: ProjectDraft): Promise<boolean>
  onCancel(): void
}

export function ProjectForm({
  children,
  initialValue = { name: '', description: '' },
  nameError,
  keyError,
  projectKey,
  descriptionError,
  submitting,
  disabled = false,
  submitLabel,
  onSubmit,
  onCancel,
}: ProjectFormProps) {
  const [draft, setDraft] = useState(initialValue)
  const [clientNameError, setClientNameError] = useState<string>()
  const [customKey, setCustomKey] = useState<string>()
  const [clientKeyError, setClientKeyError] = useState<string>()
  const displayedKey =
    projectKey ??
    customKey ??
    (draft.name.trim() ? suggestProjectKey(draft.name) : '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const normalizedName = draft.name.trim()
    const nextError = !normalizedName
      ? 'Name is required.'
      : normalizedName.length > PROJECT_NAME_MAX_LENGTH
        ? 'Name is too long.'
        : undefined
    setClientNameError(nextError)
    const key = displayedKey.trim().toUpperCase()
    const invalidKey = !projectKey && !PROJECT_KEY_PATTERN.test(key)
    setClientKeyError(
      invalidKey
        ? 'Use 2–8 letters or digits, starting with a letter.'
        : undefined,
    )
    if (nextError || invalidKey) return
    await onSubmit({
      name: normalizedName,
      description: draft.description,
      ...(projectKey ? {} : { key }),
    })
  }

  return (
    <form className="td-project-form" onSubmit={submit}>
      <div className="td-project-form__fields">
        {children}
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
                setDraft((current) => ({
                  ...current,
                  name: event.target.value,
                }))
                setClientNameError(undefined)
              }}
            />
          )}
        </FormField>
        <FormField
          label="Project key"
          error={clientKeyError ?? keyError}
          required={!projectKey}
        >
          {(props) => (
            <Input
              {...props}
              disabled={submitting || disabled}
              maxLength={8}
              readOnly={!!projectKey}
              value={displayedKey}
              onChange={(event) => {
                setCustomKey(event.target.value.toUpperCase())
                setClientKeyError(undefined)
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
      </div>
      <footer className="td-project-form__actions">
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
      </footer>
    </form>
  )
}

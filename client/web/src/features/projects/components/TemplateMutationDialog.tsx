import { Dialog } from '@base-ui/react/dialog'
import { useRef, useState, type FormEvent } from 'react'
import type {
  ProjectTemplate,
  ProjectTemplateMetadata,
} from '../../../api/project-template-api'
import { PROJECT_TEMPLATE_REQUEST_MESSAGE } from '../../../constants/project-request-messages'
import { ApiError } from '../../../lib/api'
import { Alert, Button, FormField, Input } from '../../../ui'
import { projectFieldError } from '../project-errors'
import { templateError, templateValidationMessages } from '../project-templates'

export type TemplateMutation =
  | { kind: 'save'; name: string }
  | { kind: 'edit' | 'delete'; template: ProjectTemplate }

const titles = {
  save: 'Save as template',
  edit: 'Edit template',
  delete: 'Delete template',
}

export function TemplateMutationDialog({
  action,
  onSubmit,
  onClose,
  onReload,
}: {
  action: TemplateMutation
  onSubmit: (metadata: ProjectTemplateMetadata) => Promise<void>
  onClose: () => void
  onReload?: () => void
}) {
  const [name, setName] = useState(
    action.kind === 'save' ? action.name : action.template.name,
  )
  const [description, setDescription] = useState(
    action.kind === 'save' ? '' : (action.template.description ?? ''),
  )
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState<unknown>()
  const deleting = action.kind === 'delete'
  const stale =
    action.kind !== 'save' &&
    error instanceof ApiError &&
    [404, 409].includes(error.status)
  const forbidden = error instanceof ApiError && error.status === 403
  const nameError = projectFieldError(error, 'name')
  const descriptionError = projectFieldError(error, 'description')
  const validationMessages = templateValidationMessages(error, [
    'name',
    'description',
  ])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending.current || stale || forbidden || (!deleting && !name.trim()))
      return
    pending.current = true
    setBusy(true)
    setError(undefined)
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() || null,
      })
    } catch (reason) {
      setError(reason)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="td-template-dialog__backdrop" />
        <Dialog.Viewport className="td-project-modal td-template-dialog__viewport">
          <Dialog.Popup className="td-project-modal__dialog">
            <header className="td-project-modal__header">
              <Dialog.Title>{titles[action.kind]}</Dialog.Title>
            </header>
            <form className="td-project-form" onSubmit={submit}>
              {action.kind === 'delete' ? (
                <Dialog.Description>
                  Delete “{action.template.name}” from this workspace? Projects
                  created from it will keep their data.
                </Dialog.Description>
              ) : (
                <>
                  {action.kind === 'save' && (
                    <Dialog.Description>
                      Save the current board columns, tasks, subtasks, labels,
                      priorities and estimates as a workspace template.
                      Assignees, dates, comments, activity, time entries,
                      existing sprints and integrations stay with this project.
                    </Dialog.Description>
                  )}
                  <FormField label="Template name" required error={nameError}>
                    {(props) => (
                      <Input
                        {...props}
                        required
                        autoFocus
                        disabled={busy}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    )}
                  </FormField>
                  <FormField label="Description" error={descriptionError}>
                    {(props) => (
                      <textarea
                        {...props}
                        className="td-project-form__textarea"
                        rows={3}
                        disabled={busy}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                      />
                    )}
                  </FormField>
                </>
              )}
              {validationMessages.length > 0 ? (
                <Alert
                  role="alert"
                  variant="error"
                  title={PROJECT_TEMPLATE_REQUEST_MESSAGE.saveFailed}
                >
                  <ul>
                    {validationMessages.map((message, index) => (
                      <li key={index}>{message}</li>
                    ))}
                  </ul>
                </Alert>
              ) : (
                Boolean(error && !nameError && !descriptionError) && (
                  <Alert
                    role="alert"
                    variant="error"
                    title={templateError(
                      error,
                      PROJECT_TEMPLATE_REQUEST_MESSAGE.mutationFailed,
                    )}
                  />
                )
              )}
              <div className="td-project-form__actions">
                {stale && onReload ? (
                  <Button type="button" onClick={onReload}>
                    {PROJECT_TEMPLATE_REQUEST_MESSAGE.reload}
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant={deleting ? 'danger' : 'primary'}
                    loading={busy}
                    disabled={forbidden || (!deleting && !name.trim())}
                  >
                    {action.kind === 'edit'
                      ? 'Save changes'
                      : titles[action.kind]}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={onClose}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

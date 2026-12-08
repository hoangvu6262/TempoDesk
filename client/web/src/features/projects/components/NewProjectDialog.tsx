import { Dialog } from '@base-ui/react/dialog'
import { useCallback, useRef, useState, type RefObject } from 'react'
import type {
  Project,
  ProjectApi,
  ProjectDraft,
} from '../../../api/project-api'
import { useAppToast } from '../../../app/useAppToast'
import {
  PROJECT_REQUEST_MESSAGE,
  PROJECT_TEMPLATE_REQUEST_MESSAGE,
} from '../../../constants/project-request-messages'
import { ApiError } from '../../../lib/api'
import { Button, FormField, Select, Skeleton } from '../../../ui'
import { projectFieldError, projectRequestError } from '../project-errors'
import {
  createTemplateRequestId,
  templateError,
  templateValidationMessages,
  useProjectTemplateApi,
  useTemplateResource,
} from '../project-templates'
import { ProjectForm } from './ProjectForm'
import { TemplateLoadError, TemplatePreview } from './TemplatePreview'

const projectSourceOptions = [
  { value: 'blank', label: 'Blank project' },
  { value: 'template', label: 'Project template' },
]

type NewProjectDialogProps = {
  workspaceId: string
  api: ProjectApi
  trigger: RefObject<HTMLButtonElement | null>
  initialTemplateId?: string
  accessRevoked: boolean
  onClose: () => void
  onCreated: (project: Project) => void
  onAccessRevoked: () => void
  onWorkspaceUnavailable: () => Promise<void>
}

export function NewProjectDialog({
  workspaceId,
  api,
  trigger,
  initialTemplateId,
  accessRevoked,
  onClose,
  onCreated,
  onAccessRevoked,
  onWorkspaceUnavailable,
}: NewProjectDialogProps) {
  const notify = useAppToast()
  const templateApi = useProjectTemplateApi(workspaceId)
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    key?: string
    description?: string
  }>()
  const [fromTemplate, setFromTemplate] = useState(Boolean(initialTemplateId))
  const [templateId, setTemplateId] = useState(initialTemplateId ?? '')
  const cloneRequests = useRef(new Map<string, string>())
  const submittingRef = useRef(false)
  const loadTemplates = useCallback(
    (signal: AbortSignal) =>
      fromTemplate ? templateApi.list(signal) : undefined,
    [fromTemplate, templateApi],
  )
  const loadPreview = useCallback(
    (signal: AbortSignal) =>
      fromTemplate && templateId
        ? templateApi.preview(templateId, signal)
        : undefined,
    [fromTemplate, templateApi, templateId],
  )
  const templates = useTemplateResource(loadTemplates)
  const preview = useTemplateResource(loadPreview)
  const templateOptions = templates.value?.map(({ id, kind, name }) => ({
    value: id,
    label: `${name} (${kind === 'system' ? 'System' : 'Workspace'})`,
  }))

  async function createProject(draft: ProjectDraft) {
    if (
      accessRevoked ||
      submittingRef.current ||
      (fromTemplate && !preview.value)
    )
      return false
    submittingRef.current = true
    setSubmitting(true)
    setFieldErrors(undefined)
    try {
      let project
      if (fromTemplate) {
        const normalizedDraft = {
          ...draft,
          description: draft.description.trim(),
        }
        const fingerprint = JSON.stringify([templateId, normalizedDraft])
        const requestId =
          cloneRequests.current.get(fingerprint) ?? createTemplateRequestId()
        cloneRequests.current.set(fingerprint, requestId)
        project = await templateApi.clone(
          templateId,
          requestId,
          normalizedDraft,
        )
      } else {
        project = await api.createProject(workspaceId, draft)
      }
      notify(PROJECT_REQUEST_MESSAGE.created, 'success')
      onCreated(project)
      return true
    } catch (reason) {
      const key = projectFieldError(reason, 'key')
      setFieldErrors({
        name: projectFieldError(reason, 'name'),
        key,
        description: projectFieldError(reason, 'description'),
      })
      if (reason instanceof ApiError && reason.status === 403) {
        onAccessRevoked()
        notify(PROJECT_REQUEST_MESSAGE.createForbidden, 'error')
      } else if (
        reason instanceof ApiError &&
        reason.status === 404 &&
        !fromTemplate
      ) {
        await onWorkspaceUnavailable()
      } else if (fromTemplate) {
        const messages = templateValidationMessages(reason, [
          'name',
          'key',
          'description',
        ])
        if (messages.length || !key) {
          notify(
            messages.join(' ') ||
              templateError(reason, PROJECT_REQUEST_MESSAGE.createFailed),
            'error',
          )
        }
      } else if (!key) {
        notify(
          projectRequestError(reason, PROJECT_REQUEST_MESSAGE.createFailed),
          'error',
        )
      }
      return false
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => !open && !submittingRef.current && onClose()}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="td-template-dialog__backdrop" />
        <Dialog.Viewport className="td-project-modal td-template-dialog__viewport">
          <Dialog.Popup
            className="td-project-modal__dialog td-project-modal__dialog--fixed"
            finalFocus={trigger}
          >
            <header className="td-project-modal__header">
              <Dialog.Title>New project</Dialog.Title>
              <Button
                size="small"
                variant="ghost"
                disabled={submitting}
                onClick={onClose}
              >
                Close
              </Button>
            </header>
            <ProjectForm
              nameError={fieldErrors?.name}
              keyError={fieldErrors?.key}
              descriptionError={fieldErrors?.description}
              submitting={submitting}
              disabled={accessRevoked || (fromTemplate && !preview.value)}
              submitLabel="Create project"
              onSubmit={createProject}
              onCancel={onClose}
            >
              <div className="td-template-picker">
                <FormField label="Start from">
                  {(props) => (
                    <Select
                      {...props}
                      type="button"
                      options={projectSourceOptions}
                      disabled={submitting}
                      value={fromTemplate ? 'template' : 'blank'}
                      onValueChange={(value) =>
                        setFromTemplate(value === 'template')
                      }
                    />
                  )}
                </FormField>
                {fromTemplate &&
                  (templates.error ? (
                    <TemplateLoadError
                      error={templates.error}
                      message={PROJECT_TEMPLATE_REQUEST_MESSAGE.listFailed}
                      retry={templates.reload}
                    />
                  ) : templateOptions ? (
                    <FormField label="Project template">
                      {(props) => (
                        <Select
                          {...props}
                          type="button"
                          options={templateOptions}
                          disabled={submitting || templateOptions.length === 0}
                          value={templateId}
                          onValueChange={setTemplateId}
                          placeholder={
                            templateOptions.length
                              ? 'Select a template'
                              : 'No templates available'
                          }
                        />
                      )}
                    </FormField>
                  ) : (
                    <Skeleton
                      label={PROJECT_TEMPLATE_REQUEST_MESSAGE.loadingList}
                      layout="cards"
                    />
                  ))}
                {fromTemplate && templateId && (
                  <TemplatePreview
                    preview={preview.value}
                    error={preview.error}
                    retry={preview.reload}
                  />
                )}
              </div>
            </ProjectForm>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

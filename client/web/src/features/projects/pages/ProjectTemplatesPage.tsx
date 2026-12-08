import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { useAppToast } from '../../../app/useAppToast'
import type { ProjectTemplateMetadata } from '../../../api/project-template-api'
import { PROJECT_TEMPLATE_REQUEST_MESSAGE } from '../../../constants/project-request-messages'
import { Button, Skeleton } from '../../../ui'
import { useSelectedWorkspace } from '../../workspaces/routes/useSelectedWorkspace'
import {
  TemplateLoadError,
  TemplatePreview,
} from '../components/TemplatePreview'
import {
  TemplateMutationDialog,
  type TemplateMutation,
} from '../components/TemplateMutationDialog'
import { canManageProjects } from '../project-permissions'
import {
  useProjectTemplateApi,
  useTemplateResource,
} from '../project-templates'
import './ProjectPages.scss'

export function ProjectTemplatesPage() {
  const workspace = useSelectedWorkspace()
  const notify = useAppToast()
  const api = useProjectTemplateApi(workspace.id)
  const canManage = canManageProjects(workspace.role)
  const [selected, setSelected] = useState<string>()
  const [action, setAction] =
    useState<Exclude<TemplateMutation, { kind: 'save' }>>()
  const templates = useTemplateResource(api.list)
  const loadPreview = useCallback(
    (signal: AbortSignal) =>
      selected ? api.preview(selected, signal) : undefined,
    [api, selected],
  )
  const preview = useTemplateResource(loadPreview)

  function reload() {
    setAction(undefined)
    setSelected(undefined)
    templates.reload()
  }

  async function mutate(metadata: ProjectTemplateMetadata) {
    if (!action) return
    if (action.kind === 'delete') {
      await api.remove(action.template)
      notify(PROJECT_TEMPLATE_REQUEST_MESSAGE.deleted, 'success')
    } else {
      await api.update(action.template, metadata)
      notify(PROJECT_TEMPLATE_REQUEST_MESSAGE.updated, 'success')
    }
    reload()
  }

  return (
    <section className="td-project-page" aria-labelledby="templates-heading">
      <Link className="td-project-page__back" to="../projects">
        Back to projects
      </Link>
      <header className="td-project-page__header">
        <h1 id="templates-heading">Project templates</h1>
      </header>
      {templates.error ? (
        <TemplateLoadError
          error={templates.error}
          message={PROJECT_TEMPLATE_REQUEST_MESSAGE.listFailed}
          retry={reload}
        />
      ) : templates.value ? (
        <div className="td-template-catalog">
          {(['workspace', 'system'] as const).map((kind) => {
            const items = templates.value?.filter(
              (template) => template.kind === kind,
            )
            return (
              <section key={kind} aria-labelledby={`${kind}-templates`}>
                <h2 id={`${kind}-templates`}>
                  {kind === 'workspace'
                    ? 'Workspace templates'
                    : 'System templates'}
                </h2>
                {items?.length ? (
                  <ul className="td-template-catalog__list">
                    {items.map((template) => (
                      <li
                        key={template.id}
                        className="td-template-catalog__item"
                      >
                        <div className="td-template-catalog__row">
                          <div>
                            <h3>{template.name}</h3>
                            {template.description &&
                              selected !== template.id && (
                                <p>{template.description}</p>
                              )}
                          </div>
                          <div className="td-project-page__actions">
                            <Button
                              size="small"
                              variant="secondary"
                              aria-expanded={selected === template.id}
                              aria-label={
                                selected === template.id
                                  ? `Hide preview of ${template.name}`
                                  : `Preview ${template.name}`
                              }
                              onClick={() =>
                                setSelected(
                                  selected === template.id
                                    ? undefined
                                    : template.id,
                                )
                              }
                            >
                              {selected === template.id
                                ? 'Hide preview'
                                : 'Preview'}
                            </Button>
                            {canManage && kind === 'workspace' && (
                              <>
                                <Button
                                  size="small"
                                  variant="secondary"
                                  aria-label={`Edit ${template.name}`}
                                  onClick={() =>
                                    setAction({ kind: 'edit', template })
                                  }
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="small"
                                  variant="ghost"
                                  aria-label={`Delete ${template.name}`}
                                  onClick={() =>
                                    setAction({ kind: 'delete', template })
                                  }
                                >
                                  Delete
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                        {selected === template.id && (
                          <TemplatePreview
                            preview={preview.value}
                            error={preview.error}
                            retry={preview.reload}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No {kind} templates.</p>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <Skeleton
          label={PROJECT_TEMPLATE_REQUEST_MESSAGE.loadingList}
          layout="cards"
        />
      )}
      {action && canManage && (
        <TemplateMutationDialog
          action={action}
          onClose={() => setAction(undefined)}
          onReload={reload}
          onSubmit={mutate}
        />
      )}
    </section>
  )
}

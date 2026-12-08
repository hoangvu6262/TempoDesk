import { IconArrowLeft, IconFolder, IconTemplate } from '@tabler/icons-react'
import { useCallback, useEffect, useRef, useState } from 'react'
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
import { systemTemplateDetails } from '../project-template-art'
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
  const previewRef = useRef<HTMLDivElement>(null)
  const [action, setAction] =
    useState<Exclude<TemplateMutation, { kind: 'save' }>>()
  const templates = useTemplateResource(api.list)
  const loadPreview = useCallback(
    (signal: AbortSignal) =>
      selected ? api.preview(selected, signal) : undefined,
    [api, selected],
  )
  const preview = useTemplateResource(loadPreview)
  const selectedTemplate = templates.value?.find(({ id }) => id === selected)

  useEffect(() => {
    if (selected) previewRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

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
    <section
      className="td-project-page td-template-library"
      aria-labelledby="templates-heading"
    >
      <Link className="td-project-page__back" to="../projects">
        <IconArrowLeft aria-hidden="true" /> Back to projects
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
          {(['system', 'workspace'] as const).map((kind) => {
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
                  <ul
                    className={`td-template-catalog__list td-template-catalog__list--${kind}`}
                  >
                    {items.map((template) => {
                      const art = systemTemplateDetails.get(template.id)
                      const description =
                        art?.description ?? template.description
                      return (
                        <li
                          key={template.id}
                          className="td-template-catalog__item"
                          data-selected={selected === template.id}
                        >
                          {kind === 'system' && (
                            <div
                              className="td-template-catalog__art"
                              aria-hidden="true"
                            >
                              {art ? (
                                <img
                                  src={art.imageSrc}
                                  alt=""
                                  width={600}
                                  height={400}
                                />
                              ) : (
                                <IconTemplate />
                              )}
                            </div>
                          )}
                          <div className="td-template-catalog__row">
                            <div>
                              <h3>{template.name}</h3>
                              {description && <p>{description}</p>}
                            </div>
                            <div className="td-project-page__actions">
                              <Button
                                size="small"
                                variant="secondary"
                                aria-expanded={selected === template.id}
                                aria-controls={
                                  selected === template.id
                                    ? 'catalog-template-preview'
                                    : undefined
                                }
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
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="td-template-catalog__empty">
                    <IconFolder aria-hidden="true" />
                    <div>
                      <p>No {kind} templates.</p>
                      {kind === 'workspace' && canManage && (
                        <small>
                          Open a project and choose Save as template to add one
                          here.
                        </small>
                      )}
                    </div>
                  </div>
                )}
                {selectedTemplate?.kind === kind && (
                  <div
                    id="catalog-template-preview"
                      ref={previewRef}
                    className="td-template-catalog__preview"
                  >
                    <h3>{selectedTemplate.name} preview</h3>
                    <TemplatePreview
                      preview={preview.value}
                      error={preview.error}
                      retry={preview.reload}
                    />
                  </div>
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

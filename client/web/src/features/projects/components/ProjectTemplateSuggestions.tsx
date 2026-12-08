import { systemTemplateDetails } from '../project-template-art'
import { PROJECT_TEMPLATE_REQUEST_MESSAGE } from '../../../constants/project-request-messages'
import { Skeleton } from '../../../ui'
import {
  useProjectTemplateApi,
  useTemplateResource,
} from '../project-templates'
import { TemplateLoadError } from './TemplatePreview'
import { ProjectTemplateCard } from './ProjectTemplateCard'

export function ProjectTemplateSuggestions({
  workspaceId,
  onUseTemplate,
}: {
  workspaceId: string
  onUseTemplate?: (templateId: string, trigger: HTMLButtonElement) => void
}) {
  const api = useProjectTemplateApi(workspaceId)
  const templates = useTemplateResource(api.list)
  const systemTemplates = templates.value?.filter(
    (template) => template.kind === 'system',
  )

  if (systemTemplates?.length === 0) return null

  return (
    <section
      className="td-template-suggestions"
      aria-labelledby="suggested-templates-heading"
    >
      <h2 id="suggested-templates-heading">Suggested templates</h2>
      {templates.error ? (
        <TemplateLoadError
          error={templates.error}
          message={PROJECT_TEMPLATE_REQUEST_MESSAGE.listFailed}
          retry={templates.reload}
        />
      ) : systemTemplates ? (
        <ul className="td-template-suggestions__cards">
          {systemTemplates.map((template) => {
            const details = systemTemplateDetails.get(template.id)
            return (
              <ProjectTemplateCard
                key={template.id}
                name={template.name}
                description={details?.description ?? template.description}
                imageSrc={details?.imageSrc}
                onUse={
                  onUseTemplate &&
                  ((trigger) => onUseTemplate(template.id, trigger))
                }
              />
            )
          })}
        </ul>
      ) : (
        <Skeleton
          label={PROJECT_TEMPLATE_REQUEST_MESSAGE.loadingList}
          layout="cards"
        />
      )}
    </section>
  )
}

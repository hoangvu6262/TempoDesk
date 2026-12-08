import checklistArt from '../../../assets/project-templates/checklist.jpg'
import kanbanArt from '../../../assets/project-templates/kanban.jpg'
import scrumArt from '../../../assets/project-templates/scrum.jpg'
import { PROJECT_TEMPLATE_REQUEST_MESSAGE } from '../../../constants/project-request-messages'
import { Skeleton } from '../../../ui'
import {
  useProjectTemplateApi,
  useTemplateResource,
} from '../project-templates'
import { TemplateLoadError } from './TemplatePreview'
import { ProjectTemplateCard } from './ProjectTemplateCard'

const systemTemplateDetails = new Map([
  [
    '46a00000-0000-4000-8000-000000000001',
    {
      imageSrc: kanbanArt,
      description:
        'Start with an empty board for work that flows continuously, without sprints.',
    },
  ],
  [
    '46a00000-0000-4000-8000-000000000002',
    {
      imageSrc: scrumArt,
      description:
        'Prioritize work in a backlog and plan it into sprints you create.',
    },
  ],
  [
    '46a00000-0000-4000-8000-000000000003',
    {
      imageSrc: checklistArt,
      description:
        'Start with a sample task and subtasks for work that follows a checklist.',
    },
  ],
])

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

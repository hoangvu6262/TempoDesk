import type { AxiosInstance } from 'axios'
import type { Project, ProjectDraft } from './project-api'
import type { ProjectTaskStatus } from './project-task-status-api'

export type ProjectTemplate = {
  id: string
  kind: 'system' | 'workspace'
  name: string
  description: string | null
  rowVersion: number
}

export type ProjectTemplateMetadata = Pick<
  ProjectTemplate,
  'name' | 'description'
>

export type ProjectTemplatePreview = {
  summary: ProjectTemplate
  payload: {
    backlogSprintEnabled: boolean
    statuses: Pick<
      ProjectTaskStatus,
      'name' | 'category' | 'color' | 'isDefault'
    >[]
    tasks: {
      key: string
      parentKey?: string | null
      type: string
      title: string
      description?: string | null
      priority: string
      estimatedMinutes?: number | null
      labels: string[]
    }[]
  }
}

export function createProjectTemplateApi(
  client: AxiosInstance,
  workspaceId: string,
) {
  const workspace = `/api/workspaces/${encodeURIComponent(workspaceId)}`
  const templates = `${workspace}/project-templates`
  const templatePath = (id: string) => `${templates}/${encodeURIComponent(id)}`

  return {
    async list(signal: AbortSignal) {
      return (await client.get<ProjectTemplate[]>(templates, { signal })).data
    },
    async preview(id: string, signal: AbortSignal) {
      return (
        await client.get<ProjectTemplatePreview>(templatePath(id), { signal })
      ).data
    },
    async save(projectId: string, metadata: ProjectTemplateMetadata) {
      return (
        await client.post<ProjectTemplatePreview>(`${templates}/from-project`, {
          projectId,
          ...metadata,
        })
      ).data
    },
    async update(template: ProjectTemplate, metadata: ProjectTemplateMetadata) {
      return (
        await client.patch<ProjectTemplate>(templatePath(template.id), {
          ...metadata,
          rowVersion: template.rowVersion,
        })
      ).data
    },
    async remove(template: ProjectTemplate) {
      await client.delete(templatePath(template.id), {
        data: { rowVersion: template.rowVersion },
      })
    },
    async clone(templateId: string, requestId: string, draft: ProjectDraft) {
      return (
        await client.post<Project>(`${workspace}/projects/from-template`, {
          ...draft,
          templateId,
          requestId,
        })
      ).data
    },
  }
}

import type { AxiosInstance } from 'axios'

export type Project = {
  id: string
  key: string
  name: string
  description: string | null
  backlogSprintEnabled: boolean
  createdAt: string
  updatedAt: string
}

export type ProjectDraft = {
  name: string
  description: string
  key?: string
}

export type ProjectApi = {
  listProjects(workspaceId: string): Promise<Project[]>
  getProject(workspaceId: string, projectId: string): Promise<Project>
  createProject(workspaceId: string, draft: ProjectDraft): Promise<Project>
  updateProject(
    workspaceId: string,
    projectId: string,
    draft: ProjectDraft,
  ): Promise<Project>
}

const pathId = (value: string) => encodeURIComponent(value)
const projectPath = (workspaceId: string) =>
  `/api/workspaces/${pathId(workspaceId)}/projects`

export function createProjectApi(client: AxiosInstance): ProjectApi {
  return {
    listProjects: async (workspaceId) =>
      (await client.get<Project[]>(projectPath(workspaceId))).data,
    getProject: async (workspaceId, projectId) =>
      (
        await client.get<Project>(
          `${projectPath(workspaceId)}/${pathId(projectId)}`,
        )
      ).data,
    createProject: async (workspaceId, draft) =>
      (await client.post<Project>(projectPath(workspaceId), draft)).data,
    updateProject: async (workspaceId, projectId, draft) =>
      (
        await client.patch<Project>(
          `${projectPath(workspaceId)}/${pathId(projectId)}`,
          draft,
        )
      ).data,
  }
}

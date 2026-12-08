import type { AxiosInstance } from 'axios'

export type WorkSessionDraft = {
  assignedUserId: string
  plannedStart: string
  plannedEnd: string
}

export type WorkSession = WorkSessionDraft & {
  id: string
  workspaceId: string
  projectId: string
  taskId: string
  createdByUserId: string
  createdAt: string
  updatedAt: string
  rowVersion: number
}

export function workSessionApi(
  client: AxiosInstance,
  workspaceId: string,
  projectId: string,
) {
  const project = `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`
  const sessions = `${project}/work-sessions`

  return {
    list: async (from: string, to: string, signal?: AbortSignal) =>
      (
        await client.get<WorkSession[]>(sessions, {
          params: { from, to },
          signal,
        })
      ).data,
    create: async (taskId: string, draft: WorkSessionDraft) =>
      (
        await client.post<WorkSession>(
          `${project}/tasks/${encodeURIComponent(taskId)}/work-sessions`,
          draft,
        )
      ).data,
    update: async (
      sessionId: string,
      rowVersion: number,
      draft: WorkSessionDraft,
    ) =>
      (
        await client.put<WorkSession>(
          `${sessions}/${encodeURIComponent(sessionId)}`,
          draft,
          {
            headers: { 'If-Match': `"${rowVersion}"` },
          },
        )
      ).data,
  }
}

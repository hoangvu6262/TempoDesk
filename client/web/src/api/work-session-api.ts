import type { AxiosInstance } from 'axios'

export type WorkSessionStatus = 'planned' | 'completed' | 'cancelled'

export type WorkSessionDraft = {
  assignedUserIds: string[]
  plannedStart: string
  plannedEnd: string
  estimatedMinutes: number | null
  status: WorkSessionStatus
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
  const session = (id: string) => `${sessions}/${encodeURIComponent(id)}`
  const version = (rowVersion: number) => ({
    headers: { 'If-Match': `"${rowVersion}"` },
  })

  return {
    listUnscheduledTaskIds: async (signal?: AbortSignal) =>
      (
        await client.get<string[]>(`${sessions}/unscheduled-task-ids`, {
          signal,
        })
      ).data,
    list: async (
      from: string,
      to: string,
      signal?: AbortSignal,
      memberIds?: string[],
    ) =>
      (
        await client.get<WorkSession[]>(sessions, {
          params: { from, to, memberIds },
          paramsSerializer: { indexes: null },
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
          session(sessionId),
          draft,
          version(rowVersion),
        )
      ).data,
    copy: (id: string, rowVersion: number, draft: WorkSessionDraft) =>
      client.post<WorkSession>(
        `${session(id)}/copy`,
        draft,
        version(rowVersion),
      ),
    remove: (id: string, rowVersion: number) =>
      client.delete(session(id), version(rowVersion)),
  }
}

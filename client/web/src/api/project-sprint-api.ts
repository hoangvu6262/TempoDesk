import type { AxiosInstance } from 'axios'
import type { TaskPriority, TaskType, WorkTask } from './task-api'
import type { StatusColor, TaskStatus } from './project-task-status-api'

export type SprintDraft = {
  name: string
  goal: string | null
  startDate: string | null
  endDate: string | null
}

export type Sprint = SprintDraft & {
  id: string
  status: 'draft' | 'active' | 'completed'
  rowVersion: number
  completedAt: string | null
}

export type CompletionPreview = {
  rowVersion: number
  completionToken: string
  finishedCount: number
  unfinishedCount: number
  carriedCount: number
  blockedParentIds: string[]
}

export type SprintSnapshotItem = {
  taskId: string
  parentTaskId: string | null
  key: string
  title: string
  description: string | null
  type: TaskType
  priority: TaskPriority
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
  statusId: string
  statusName: string
  statusCategory: TaskStatus
  statusColor: StatusColor
  carried: boolean
  destinationSprintId: string | null
}

export function projectSprintApi(
  client: AxiosInstance,
  workspace: string,
  project: string,
) {
  const path = `/api/workspaces/${encodeURIComponent(workspace)}/projects/${encodeURIComponent(project)}`
  const collection = `${path}/sprints`
  const sprint = (id: string) => `${collection}/${encodeURIComponent(id)}`
  const version = (rowVersion: number) => ({
    headers: { 'If-Match': `"${rowVersion}"` },
  })

  return {
    list: async (signal?: AbortSignal) =>
      (await client.get<Sprint[]>(collection, { signal })).data,
    create: (draft: SprintDraft) => client.post(collection, draft),
    update: (item: Sprint, draft: SprintDraft) =>
      client.put(sprint(item.id), draft, version(item.rowVersion)),
    start: (item: Sprint) =>
      client.post(`${sprint(item.id)}/start`, null, version(item.rowVersion)),
    remove: (item: Sprint) =>
      client.delete(sprint(item.id), version(item.rowVersion)),
    preview: async (id: string, signal: AbortSignal) =>
      (
        await client.get<CompletionPreview>(
          `${sprint(id)}/completion-preview`,
          { signal },
        )
      ).data,
    complete: (
      id: string,
      preview: CompletionPreview,
      destinationSprintId: string | null,
    ) =>
      client.post(
        `${sprint(id)}/complete`,
        { completionToken: preview.completionToken, destinationSprintId },
        version(preview.rowVersion),
      ),
    snapshot: async (id: string, signal: AbortSignal) =>
      (
        await client.get<SprintSnapshotItem[]>(`${sprint(id)}/snapshot`, {
          signal,
        })
      ).data,
    move: (task: WorkTask, destinationSprintId: string | null) =>
      client.put(
        `${path}/tasks/${encodeURIComponent(task.id)}/sprint`,
        { destinationSprintId },
        version(task.rowVersion),
      ),
  }
}

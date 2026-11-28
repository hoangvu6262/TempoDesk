import type { AxiosInstance } from 'axios'

export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type TaskPriority = 'none' | 'low' | 'medium' | 'high' | 'urgent'

export type TaskAssignee = { userId: string; email: string }
export type TaskLabel = { id: string; name: string }

export type WorkTask = {
  id: string
  workspaceId: string
  projectId: string
  parentTaskId: string | null
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
  sourceType: string
  sortKey: number
  rowVersion: number
  createdAt: string
  updatedAt: string
  assignees: TaskAssignee[]
  labels: TaskLabel[]
}

export type TaskDraft = {
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
}

export type TaskApi = {
  listTasks(workspaceId: string, projectId: string): Promise<WorkTask[]>
  getTask(workspaceId: string, taskId: string): Promise<WorkTask>
  moveTask(
    task: WorkTask,
    status: TaskStatus,
    beforeTaskId: string | null,
  ): Promise<void>
  createTask(
    workspaceId: string,
    projectId: string,
    draft: TaskDraft,
  ): Promise<WorkTask>
}

const pathId = (value: string) => encodeURIComponent(value)

export function createTaskApi(client: AxiosInstance): TaskApi {
  return {
    listTasks: async (workspaceId, projectId) =>
      (
        await client.get<WorkTask[]>(
          `/api/workspaces/${pathId(workspaceId)}/projects/${pathId(projectId)}/tasks`,
        )
      ).data,
    getTask: async (workspaceId, taskId) =>
      (
        await client.get<WorkTask>(
          `/api/workspaces/${pathId(workspaceId)}/tasks/${pathId(taskId)}`,
        )
      ).data,
    moveTask: async (task, status, beforeTaskId) => {
      await client.patch(
        `/api/workspaces/${pathId(task.workspaceId)}/tasks/${pathId(task.id)}`,
        { status, boardPosition: { beforeTaskId } },
        { headers: { 'If-Match': `"${task.rowVersion}"` } },
      )
    },
    createTask: async (workspaceId, projectId, draft) =>
      (
        await client.post<WorkTask>(
          `/api/workspaces/${pathId(workspaceId)}/projects/${pathId(projectId)}/tasks`,
          draft,
        )
      ).data,
  }
}

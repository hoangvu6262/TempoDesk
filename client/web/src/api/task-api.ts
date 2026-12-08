import type { AxiosInstance } from 'axios'
import type { ProjectTaskStatus } from './project-task-status-api'

export type { TaskStatus } from './project-task-status-api'
export type TaskPriority = 'none' | 'low' | 'medium' | 'high' | 'urgent'
export type TaskType = 'task' | 'subtask' | 'story' | 'bug'

export type TaskAssignee = { userId: string; email: string }
export type TaskLabel = { id: string; name: string }
export type CommentReaction = { emoji: string; count: number; reacted: boolean }
export type TaskComment = {
  isAuthor?: boolean
  parentCommentId?: string | null
  reactions?: CommentReaction[]
  id: string
  authorEmail: string
  body: string
  createdAt: string
}
export type TaskActivity = {
  id: string
  actorEmail: string
  eventType: string
  details?: Record<string, unknown>
  createdAt: string
}

export type WorkTask = {
  id: string
  workspaceId: string
  projectId: string
  parentTaskId: string | null
  sprintId: string | null
  key: string
  type: TaskType
  title: string
  description: string | null
  priority: TaskPriority
  status: ProjectTaskStatus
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
  reporterEmail?: string | null
}

export type TaskDraft = {
  title: string
  type: TaskType
  description: string | null
  priority: TaskPriority
  statusId: string | null
  startDate: string | null
  dueDate: string | null
  estimatedMinutes: number | null
}

export type MyWork = Record<
  | 'recentlyCompleted'
  | 'overdue'
  | 'today'
  | 'upcoming'
  | 'later'
  | 'unscheduled',
  WorkTask[]
>

export type TaskApi = {
  listTasks(
    workspaceId: string,
    projectId: string,
    signal?: AbortSignal,
  ): Promise<WorkTask[]>
  getTask(workspaceId: string, taskId: string): Promise<WorkTask>
  moveTask(
    task: WorkTask,
    statusId: string,
    beforeTaskId: string | null,
  ): Promise<void>
  createTask(
    workspaceId: string,
    projectId: string,
    draft: TaskDraft & { parentTaskId?: string; sprintId?: string },
  ): Promise<WorkTask>
  updateTask(task: WorkTask, patch: Partial<TaskDraft>): Promise<WorkTask>
  deleteTask(task: WorkTask): Promise<void>
  replaceAssignees(task: WorkTask, userIds: string[]): Promise<WorkTask>
  replaceLabels(task: WorkTask, names: string[]): Promise<WorkTask>
  listComments(task: WorkTask): Promise<TaskComment[]>
  addComment(
    task: WorkTask,
    body: string,
    parentCommentId?: string,
  ): Promise<TaskComment>
  editComment(
    task: WorkTask,
    comment: TaskComment,
    body: string,
  ): Promise<TaskComment>
  setCommentReaction(
    task: WorkTask,
    commentId: string,
    emoji: string,
    reacted: boolean,
  ): Promise<CommentReaction[]>
  listActivity(task: WorkTask): Promise<TaskActivity[]>
  getMyWork(timeZone: string): Promise<MyWork>
}

const pathId = (value: string) => encodeURIComponent(value)
const taskPath = (workspaceId: string, taskId: string) =>
  `/api/workspaces/${pathId(workspaceId)}/tasks/${pathId(taskId)}`

export function createTaskApi(client: AxiosInstance): TaskApi {
  return {
    listTasks: async (workspaceId, projectId, signal) =>
      (
        await client.get<WorkTask[]>(
          `/api/workspaces/${pathId(workspaceId)}/projects/${pathId(projectId)}/tasks`,
          { signal },
        )
      ).data,
    getTask: async (workspaceId, taskId) =>
      (await client.get<WorkTask>(taskPath(workspaceId, taskId))).data,
    moveTask: async (task, statusId, beforeTaskId) => {
      await client.patch(
        taskPath(task.workspaceId, task.id),
        { statusId, boardPosition: { beforeTaskId } },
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
    updateTask: async (task, patch) =>
      (
        await client.patch<WorkTask>(
          taskPath(task.workspaceId, task.id),
          patch,
          {
            headers: { 'If-Match': `"${task.rowVersion}"` },
          },
        )
      ).data,
    deleteTask: async (task) => {
      await client.delete(taskPath(task.workspaceId, task.id), {
        headers: { 'If-Match': `"${task.rowVersion}"` },
      })
    },
    replaceAssignees: async (task, userIds) =>
      (
        await client.put<WorkTask>(
          `${taskPath(task.workspaceId, task.id)}/assignees`,
          { userIds },
        )
      ).data,
    replaceLabels: async (task, names) =>
      (
        await client.put<WorkTask>(
          `${taskPath(task.workspaceId, task.id)}/labels`,
          { names },
        )
      ).data,
    listComments: async (task) =>
      (
        await client.get<TaskComment[]>(
          `${taskPath(task.workspaceId, task.id)}/comments`,
        )
      ).data,
    addComment: async (task, body, parentCommentId) =>
      (
        await client.post<TaskComment>(
          `${taskPath(task.workspaceId, task.id)}/comments`,
          { body, parentCommentId },
        )
      ).data,
    editComment: async (task, comment, body) =>
      (
        await client.put<TaskComment>(
          `${taskPath(task.workspaceId, task.id)}/comments/${comment.id}`,
          { body, previousBody: comment.body },
        )
      ).data,
    setCommentReaction: async (task, commentId, emoji, reacted) =>
      (
        await client.put<CommentReaction[]>(
          `${taskPath(task.workspaceId, task.id)}/comments/${commentId}/reactions/${encodeURIComponent(emoji)}`,
          { reacted },
        )
      ).data,
    listActivity: async (task) =>
      (
        await client.get<TaskActivity[]>(
          `${taskPath(task.workspaceId, task.id)}/activity`,
        )
      ).data,
    getMyWork: async (timeZone) =>
      (await client.get<MyWork>('/api/my-work', { params: { timeZone } })).data,
  }
}

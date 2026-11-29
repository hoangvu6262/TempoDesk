import type { WorkTask } from '../../../api/task-api'
import { projectPath } from '../../projects/project-path'

export function isTaskKey(value: string) {
  return /^[a-z][a-z0-9]{1,7}-[1-9]\d*$/i.test(value)
}

export function taskPath(task: Pick<WorkTask, 'workspaceId' | 'key'>) {
  const projectKey = task.key.split('-')[0]
  return `${projectPath(task.workspaceId, projectKey)}/tasks/${encodeURIComponent(task.key)}`
}

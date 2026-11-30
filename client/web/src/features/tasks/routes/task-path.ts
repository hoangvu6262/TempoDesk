import type { WorkTask } from '../../../api/task-api'
import { projectPath } from '../../projects/project-path'

export function isTaskKey(value: string) {
  return /^[a-z][a-z0-9]{1,7}-[1-9]\d*$/i.test(value)
}

export function taskPath(task: Pick<WorkTask, 'workspaceId' | 'key'>) {
  const projectKey = task.key.split('-')[0]
  return `${projectPath(task.workspaceId, projectKey)}/tasks/${encodeURIComponent(task.key)}`
}

export type TaskPreviewTarget = Pick<
  WorkTask,
  'workspaceId' | 'projectId' | 'id'
>

export function taskPreviewLocation(
  location: { pathname: string; search: string; hash: string },
  task: TaskPreviewTarget,
) {
  const params = new URLSearchParams(location.search)
  params.delete('previewEdit')
  params.set('preview', [task.workspaceId, task.projectId, task.id].join('/'))
  return {
    pathname: location.pathname,
    search: `?${params}`,
    hash: location.hash,
  }
}

export function readTaskPreview(search: string): TaskPreviewTarget | undefined {
  const value = new URLSearchParams(search).get('preview')
  const [workspaceId, projectId, id, extra] = value?.split('/') ?? []
  if (!workspaceId || !projectId || !id || extra !== undefined) return undefined
  return { workspaceId, projectId, id }
}

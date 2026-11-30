import { useOutletContext } from 'react-router'
import type { Project } from '../../../api/project-api'
import type { ProjectTaskStatus } from '../../../api/project-task-status-api'
import type { WorkTask } from '../../../api/task-api'
import type { Workspace } from '../../../api/workspace-api'

export type ProjectTaskRouteContext = {
  workspace: Workspace
  project: Project
}

export type TaskListRouteContext = ProjectTaskRouteContext & {
  tasks: WorkTask[] | undefined
  loadError?: string
  boardSprintId?: string
  boardCreationBlocked?: boolean
  statuses: ProjectTaskStatus[] | undefined
  saveTask(task: WorkTask): boolean
}

export function useProjectTaskRoute() {
  return useOutletContext<ProjectTaskRouteContext>()
}

export function useTaskListRoute() {
  return useOutletContext<TaskListRouteContext>()
}

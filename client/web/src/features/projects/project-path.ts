import { workspaceReference } from '../workspaces/routes/workspace-reference'

export function projectPath(workspaceId: string, projectKey: string) {
  return `/app/workspaces/${encodeURIComponent(workspaceReference(workspaceId))}/projects/${encodeURIComponent(projectKey)}`
}

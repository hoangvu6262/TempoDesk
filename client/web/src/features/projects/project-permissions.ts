import type { WorkspaceRole } from '../../api/workspace-api'

export function canManageProjects(role: WorkspaceRole) {
  return role === 'owner' || role === 'admin'
}

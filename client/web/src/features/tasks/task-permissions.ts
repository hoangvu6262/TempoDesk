import type { WorkspaceRole } from '../../api/workspace-api'

export function canManageTasks(role: WorkspaceRole) {
  return role === 'owner' || role === 'admin' || role === 'member'
}

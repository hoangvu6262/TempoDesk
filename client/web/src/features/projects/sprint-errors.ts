import { ApiError } from '../../lib/api'

export function sprintRequestError(reason: unknown, fallback: string) {
  if (!(reason instanceof ApiError)) return fallback
  if (reason.status === 403)
    return 'You do not have permission to perform this action.'
  if (reason.status === 404)
    return 'This work item, sprint, or project is no longer available.'
  if (reason.status === 409)
    return 'Project work changed. Review the current data before trying again.'
  return Object.values(reason.errors ?? {}).flat()[0] ?? fallback
}

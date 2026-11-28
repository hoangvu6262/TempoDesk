import { ApiError } from '../../lib/api'

export function taskActionError(reason: unknown, fallback: string) {
  if (!(reason instanceof ApiError)) return fallback
  if (reason.status === 401)
    return 'Your session expired. Sign in and try again.'
  if (reason.status === 403)
    return 'You do not have permission to perform this action.'
  if (reason.status === 404)
    return 'This task or workspace is no longer available.'
  if (reason.status === 409)
    return 'This task changed. Reload it before trying again.'
  return Object.values(reason.errors ?? {}).flat()[0] ?? fallback
}

export function taskFieldError(error: unknown, fieldName: string) {
  if (!(error instanceof ApiError) || !error.errors) return undefined
  const key = Object.keys(error.errors).find(
    (candidate) => candidate.toLowerCase() === fieldName.toLowerCase(),
  )
  return key ? error.errors[key][0] : undefined
}

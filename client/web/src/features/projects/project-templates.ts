import { useCallback, useEffect, useMemo, useState } from 'react'
import { createProjectTemplateApi } from '../../api/project-template-api'
import { PROJECT_TEMPLATE_REQUEST_MESSAGE } from '../../constants/project-request-messages'
import { ApiError, useApiRuntime } from '../../lib/api'
import { projectRequestError } from './project-errors'

export function useProjectTemplateApi(workspaceId: string) {
  const { client } = useApiRuntime()
  return useMemo(
    () => createProjectTemplateApi(client, workspaceId),
    [client, workspaceId],
  )
}

export function useTemplateResource<T>(
  load: (signal: AbortSignal) => Promise<T> | undefined,
) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    load: typeof load
    revision: number
    value?: T
    error?: unknown
  }>()
  const reload = useCallback(() => setRevision((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
      ?.then((value) => {
        if (!controller.signal.aborted) setResult({ load, revision, value })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ load, revision, error })
      })
    return () => controller.abort()
  }, [load, revision])

  const current =
    result?.load === load && result.revision === revision ? result : undefined
  return { value: current?.value, error: current?.error, reload }
}

export function templateError(reason: unknown, fallback: string) {
  if (reason instanceof ApiError) {
    if (reason.status === 403) return PROJECT_TEMPLATE_REQUEST_MESSAGE.forbidden
    if (reason.status === 404)
      return PROJECT_TEMPLATE_REQUEST_MESSAGE.unavailable
    if (reason.status === 409)
      return projectRequestError(
        reason,
        PROJECT_TEMPLATE_REQUEST_MESSAGE.conflict,
      )
  }
  return projectRequestError(reason, fallback)
}

export function templateValidationMessages(
  reason: unknown,
  inlineFields: string[] = [],
) {
  return reason instanceof ApiError && reason.errors
    ? Object.entries(reason.errors)
        .filter(([field]) => !inlineFields.includes(field.toLowerCase()))
        .flatMap(([, messages]) => messages)
    : []
}

export function createTemplateRequestId() {
  if (crypto.randomUUID) return crypto.randomUUID()

  // randomUUID is limited to secure contexts. getRandomValues also works on HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}

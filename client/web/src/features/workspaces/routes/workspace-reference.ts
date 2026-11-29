const workspaceIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function workspaceReference(id: string) {
  if (!workspaceIdPattern.test(id)) return id
  const bytes = id.replaceAll('-', '').match(/../g)!
  return btoa(String.fromCharCode(...bytes.map((byte) => parseInt(byte, 16))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

export function resolveWorkspaceReference(reference: string | undefined) {
  if (!reference || !/^[A-Za-z0-9_-]{22}$/.test(reference)) return reference
  const bytes = atob(reference.replaceAll('-', '+').replaceAll('_', '/') + '==')
  const hex = Array.from(bytes, (byte) =>
    byte.charCodeAt(0).toString(16).padStart(2, '0'),
  ).join('')
  const id = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
  return workspaceReference(id) === reference ? id : undefined
}

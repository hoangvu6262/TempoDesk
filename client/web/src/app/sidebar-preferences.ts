export const SIDEBAR_SHORTCUT_IDS = [
  'overview',
  'projects',
  'members',
  'sessions',
] as const

export type SidebarShortcutId = (typeof SIDEBAR_SHORTCUT_IDS)[number]

export function readHiddenShortcuts(value: string | null): SidebarShortcutId[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return SIDEBAR_SHORTCUT_IDS.filter((id) => parsed.includes(id))
  } catch {
    return []
  }
}

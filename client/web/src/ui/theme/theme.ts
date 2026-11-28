import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY } from '../../constants/storage'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = Exclude<ThemePreference, 'system'>
export const PALETTES = ['cobalt', 'teal', 'plum', 'terracotta'] as const
export type Palette = (typeof PALETTES)[number]

export function resolveTheme(
  preference: ThemePreference,
  systemIsDark: boolean,
): ResolvedTheme {
  return preference === 'system'
    ? systemIsDark
      ? 'dark'
      : 'light'
    : preference
}

export function readThemePreference(
  storage: Pick<Storage, 'getItem'> = localStorage,
): ThemePreference {
  const value = storage.getItem(THEME_STORAGE_KEY)
  return value === 'light' || value === 'dark' || value === 'system'
    ? value
    : 'light'
}

export function readPalette(
  storage: Pick<Storage, 'getItem'> = localStorage,
): Palette {
  const value = storage.getItem(PALETTE_STORAGE_KEY)
  return PALETTES.find((palette) => palette === value) ?? PALETTES[0]
}

export function applyInitialTheme() {
  const preference = readThemePreference()
  const systemIsDark = matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = resolveTheme(
    preference,
    systemIsDark,
  )
  document.documentElement.dataset.palette = readPalette()
}

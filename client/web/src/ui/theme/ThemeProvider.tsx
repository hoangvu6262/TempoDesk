import { type PropsWithChildren, useEffect, useMemo, useState } from 'react'
import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY } from '../../constants/storage'
import { readPalette, readThemePreference, resolveTheme } from './theme'
import { ThemeContext, type ThemeContextValue } from './useTheme'

export function ThemeProvider({ children }: PropsWithChildren) {
  const [media] = useState(() => matchMedia('(prefers-color-scheme: dark)'))
  const [preference, setStoredPreference] = useState(readThemePreference)
  const [palette, setStoredPalette] = useState(readPalette)
  const [systemIsDark, setSystemIsDark] = useState(media.matches)
  const resolvedTheme = resolveTheme(preference, systemIsDark)

  useEffect(() => {
    const onChange = (event: MediaQueryListEvent) =>
      setSystemIsDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [media])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.dataset.palette = palette
  }, [resolvedTheme, palette])

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      palette,
      setPreference(nextPreference) {
        localStorage.setItem(THEME_STORAGE_KEY, nextPreference)
        setStoredPreference(nextPreference)
      },
      setPalette(nextPalette) {
        localStorage.setItem(PALETTE_STORAGE_KEY, nextPalette)
        setStoredPalette(nextPalette)
      },
    }),
    [preference, resolvedTheme, palette],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

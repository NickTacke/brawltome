import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { themeAccount } from './account-themes'
import type { ThemeTokens } from './theme-palettes'
import { defaultThemeId, tokensFromColours } from './theme-palettes'
import type { SavedTheme } from './theme-storage'
import { activeThemeStorageKey, readActiveTheme, readSavedThemes, savedThemesStorageKey } from './theme-storage'
import { previewTheme, restoreActiveTheme, showTheme, storeSaved, subscribeToStorage } from './theme-store'

// storage only exists in the browser, so the server and the first render read nothing and show the default
function useStoredText(key: string): string | null {
  return useSyncExternalStore(
    subscribeToStorage,
    () => localStorage.getItem(key),
    () => null,
  )
}

function activate(id: string, tokens: ThemeTokens) {
  showTheme(id, tokens)
  void themeAccount.followBrowser()
}

export function useThemes() {
  const savedText = useStoredText(savedThemesStorageKey)
  const activeText = useStoredText(activeThemeStorageKey)
  const savedThemes = useMemo(() => readSavedThemes(savedText), [savedText])
  const activeId = readActiveTheme(activeText, savedThemes)?.id ?? defaultThemeId

  // a new theme joins the others, a known one takes its place
  function keepTheme(saved: SavedTheme) {
    const isKnown = savedThemes.some(({ id }) => id === saved.id)

    const themes = isKnown
      ? savedThemes.map((theme) => (theme.id === saved.id ? saved : theme))
      : [...savedThemes, saved]

    storeSaved(themes)
    void themeAccount.followBrowser()
  }

  function saveTheme(saved: SavedTheme) {
    keepTheme(saved)
    activate(saved.id, tokensFromColours(saved.colours))
  }

  // only the shown theme leaves a gap to fill, which the default does
  function deleteTheme(id: string, defaultTokens: ThemeTokens) {
    storeSaved(savedThemes.filter((theme) => theme.id !== id))

    if (id === activeId) {
      showTheme(defaultThemeId, defaultTokens)
    }

    void themeAccount.followBrowser()
  }

  return { activeId, savedThemes, activate, keepTheme, saveTheme, deleteTheme }
}

// hovering shows the whole page in a theme, and leaving puts the chosen one back, also when the picker closes mid hover
export function usePreview() {
  useEffect(() => restoreActiveTheme, [])

  return { preview: previewTheme, endPreview: restoreActiveTheme }
}

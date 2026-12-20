import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { ThemeColours, ThemeTokens } from './theme-palettes'
import { defaultThemeId, themeVariables, tokensFromColours } from './theme-palettes'
import type { SavedTheme } from './theme-storage'
import {
  activeThemeStorageKey,
  applyVariables,
  readActiveTheme,
  readSavedThemes,
  savedThemesStorageKey,
} from './theme-storage'

// a new theme starts from slate, so people adjust the site's look rather than someone else's
const startingColours: ThemeColours = { page: '#1c1f29', accent: '#54a0f8' }

function storedActiveVariables(): Record<string, string> | null {
  const savedThemes = readSavedThemes(localStorage.getItem(savedThemesStorageKey))

  return readActiveTheme(localStorage.getItem(activeThemeStorageKey), savedThemes)?.variables ?? null
}

// the storage event only fires in other tabs, so this tab's own writes tell the open pickers themselves
const storageListeners = new Set<() => void>()

function subscribeToStorage(listener: () => void): () => void {
  storageListeners.add(listener)

  return () => storageListeners.delete(listener)
}

function writeStorage(key: string, value: string | null) {
  if (value === null) {
    localStorage.removeItem(key)
  } else {
    localStorage.setItem(key, value)
  }

  for (const listener of storageListeners) {
    listener()
  }
}

// storage only exists in the browser, so the server and the first render read nothing and show the default
function useStoredText(key: string): string | null {
  return useSyncExternalStore(
    subscribeToStorage,
    () => localStorage.getItem(key),
    () => null,
  )
}

function activate(id: string, tokens: ThemeTokens) {
  if (id === defaultThemeId) {
    applyVariables(null)
    writeStorage(activeThemeStorageKey, null)

    return
  }

  const variables = themeVariables(tokens)

  applyVariables(variables)
  writeStorage(activeThemeStorageKey, JSON.stringify({ id, variables }))
}

function storeSaved(themes: SavedTheme[]) {
  writeStorage(savedThemesStorageKey, JSON.stringify(themes))
}

export function useThemes() {
  const savedText = useStoredText(savedThemesStorageKey)
  const activeText = useStoredText(activeThemeStorageKey)
  const savedThemes = useMemo(() => readSavedThemes(savedText), [savedText])
  const activeId = readActiveTheme(activeText, savedThemes)?.id ?? defaultThemeId

  function createTheme() {
    const theme = { id: crypto.randomUUID(), name: `Theme ${savedThemes.length + 1}`, colours: startingColours }

    storeSaved([...savedThemes, theme])
    activate(theme.id, tokensFromColours(theme.colours))
  }

  function updateTheme(next: SavedTheme) {
    storeSaved(savedThemes.map((theme) => (theme.id === next.id ? next : theme)))
    activate(next.id, tokensFromColours(next.colours))
  }

  function deleteTheme(id: string, defaultTokens: ThemeTokens) {
    storeSaved(savedThemes.filter((theme) => theme.id !== id))
    activate(defaultThemeId, defaultTokens)
  }

  return { activeId, savedThemes, activate, createTheme, updateTheme, deleteTheme }
}

function restoreActiveTheme() {
  applyVariables(storedActiveVariables())
}

function previewTheme(tokens: ThemeTokens) {
  applyVariables(themeVariables(tokens))
}

// hovering shows the whole page in a theme, and leaving puts the chosen one back, also when the picker closes mid hover
export function usePreview() {
  useEffect(() => restoreActiveTheme, [])

  return { preview: previewTheme, endPreview: restoreActiveTheme }
}

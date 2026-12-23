import type { ThemeTokens } from './theme-palettes'
import { defaultThemeId, themePresets, themeVariables, tokensFromColours } from './theme-palettes'
import type { SavedTheme, ThemeChoice } from './theme-storage'
import {
  activeThemeStorageKey,
  agreedThemesStorageKey,
  applyVariables,
  readActiveTheme,
  readAgreedThemes,
  readSavedThemes,
  savedThemesStorageKey,
} from './theme-storage'
import type { MergedThemes } from './theme-sync'

function storedActiveVariables(): Record<string, string> | null {
  const savedThemes = readSavedThemes(localStorage.getItem(savedThemesStorageKey))

  return readActiveTheme(localStorage.getItem(activeThemeStorageKey), savedThemes)?.variables ?? null
}

// the storage event only fires in other tabs, so this tab's own writes tell the open pickers themselves
const storageListeners = new Set<() => void>()

export function subscribeToStorage(listener: () => void): () => void {
  function followOtherTab(event: StorageEvent) {
    if (event.key === activeThemeStorageKey) {
      restoreActiveTheme()
    }

    listener()
  }

  storageListeners.add(listener)
  window.addEventListener('storage', followOtherTab)

  return () => {
    storageListeners.delete(listener)
    window.removeEventListener('storage', followOtherTab)
  }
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

export function showTheme(id: string, tokens: ThemeTokens) {
  if (id === defaultThemeId) {
    applyVariables(null)
    writeStorage(activeThemeStorageKey, null)

    return
  }

  const variables = themeVariables(tokens)

  applyVariables(variables)
  writeStorage(activeThemeStorageKey, JSON.stringify({ id, variables }))
}

export function storeSaved(themes: SavedTheme[]) {
  writeStorage(savedThemesStorageKey, JSON.stringify(themes))
}

export function restoreActiveTheme() {
  applyVariables(storedActiveVariables())
}

export function previewTheme(tokens: ThemeTokens) {
  applyVariables(themeVariables(tokens))
}

export function readBrowserThemes(): ThemeChoice {
  const saved = readSavedThemes(localStorage.getItem(savedThemesStorageKey))

  return { saved, activeId: readActiveTheme(localStorage.getItem(activeThemeStorageKey), saved)?.id ?? defaultThemeId }
}

// a merge always leaves a list of saved themes behind. without one the browser lost it, and what is missing then must
// not look deleted
export function readAgreed(): ThemeChoice | null {
  return localStorage.getItem(savedThemesStorageKey) === null
    ? null
    : readAgreedThemes(localStorage.getItem(agreedThemesStorageKey))
}

export function storeAgreed(agreed: ThemeChoice) {
  writeStorage(agreedThemesStorageKey, JSON.stringify(agreed))
}

function tokensOf({ saved, activeId }: ThemeChoice): ThemeTokens {
  const own = saved.find(({ id }) => id === activeId)
  const preset = themePresets.find(({ id }) => id === activeId) ?? themePresets[0]

  return own ? tokensFromColours(own.colours) : preset.tokens
}

// the page is only painted again when its theme changed, so a colour someone is trying out stays
export function storeMerged({ browser, agreed }: MergedThemes) {
  const before = readBrowserThemes()
  const tokens = tokensOf(browser)
  const isSameLook = before.activeId === browser.activeId && JSON.stringify(tokensOf(before)) === JSON.stringify(tokens)

  storeSaved(browser.saved)
  storeAgreed(agreed)

  if (!isSameLook) {
    showTheme(browser.activeId, tokens)
  }
}

import type { ThemeColours } from './theme-palettes'
import { themePresets, themeVariables } from './theme-palettes'

export type SavedTheme = { id: string; name: string; colours: ThemeColours }
export type ActiveTheme = { id: string; variables: Record<string, string> }
export type ThemeChoice = { saved: SavedTheme[]; activeId: string }

export const activeThemeStorageKey = 'brawltome-theme'
export const savedThemesStorageKey = 'brawltome-saved-themes'
export const agreedThemesStorageKey = 'brawltome-account-themes'
export const maximumSavedThemes = 8

// runs in the head before the first paint, so a saved theme never flashes the default colours
export const themeBootScript = `try{var t=JSON.parse(localStorage.getItem('${activeThemeStorageKey}'));if(t&&t.variables)for(var k in t.variables)document.documentElement.style.setProperty(k,t.variables[k])}catch(e){}`

function parse(stored: string | null): unknown {
  if (!stored) {
    return null
  }

  try {
    return JSON.parse(stored)
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSavedTheme(value: unknown): value is SavedTheme {
  if (!isRecord(value) || !isRecord(value.colours)) {
    return false
  }

  return typeof value.id === 'string' && typeof value.name === 'string' && typeof value.colours.page === 'string'
}

function isActiveTheme(value: unknown): value is ActiveTheme {
  if (!isRecord(value) || !isRecord(value.variables)) {
    return false
  }

  const hasTextValues = Object.values(value.variables).every((variable) => typeof variable === 'string')

  return typeof value.id === 'string' && hasTextValues
}

export function readSavedThemes(stored: string | null): SavedTheme[] {
  const value = parse(stored)

  return Array.isArray(value) ? value.filter(isSavedTheme) : []
}

// what this browser and the account last had in common
export function readAgreedThemes(stored: string | null): ThemeChoice | null {
  const value = parse(stored)

  if (!isRecord(value) || !Array.isArray(value.saved) || typeof value.activeId !== 'string') {
    return null
  }

  return { saved: value.saved.filter(isSavedTheme), activeId: value.activeId }
}

// null when the theme no longer exists, so a deleted or renamed theme falls back to the default
export function readActiveTheme(stored: string | null, savedThemes: SavedTheme[]): ActiveTheme | null {
  const active = parse(stored)

  if (!isActiveTheme(active)) {
    return null
  }

  const isKnown = savedThemes.some(({ id }) => id === active.id) || themePresets.some(({ id }) => id === active.id)

  return isKnown ? active : null
}

// the meta tag needs a plain colour, so the page colour is painted once and read back as rgb
function resolvedPageColour(): string {
  const probe = document.createElement('span')

  probe.style.color = 'var(--color-ink)'
  document.body.append(probe)

  const colour = getComputedStyle(probe).color
  const context = document.createElement('canvas').getContext('2d')

  probe.remove()

  if (!context) {
    return colour
  }

  context.fillStyle = colour
  context.fillRect(0, 0, 1, 1)

  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data

  return `rgb(${red} ${green} ${blue})`
}

// the address bar on phones takes this colour, so it follows the page
export function syncBrowserColour() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedPageColour())
}

export function applyVariables(variables: Record<string, string> | null) {
  const root = document.documentElement

  for (const name of Object.keys(themeVariables(themePresets[0].tokens))) {
    root.style.removeProperty(name)
  }

  for (const [name, value] of Object.entries(variables ?? {})) {
    root.style.setProperty(name, value)
  }

  syncBrowserColour()
}

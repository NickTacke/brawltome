export const MAX_SAVED_THEMES = 8

export interface SavedTheme {
  id: string
  name: string
  page: string
  accent: string
}

export interface AccountThemes {
  // a saved theme's id or the name of one the site comes with. null shows the site's default: the account never chose
  // one, or deleted the one it chose
  selectedId: string | null
  saved: SavedTheme[]
}

export class TooManyThemesError extends Error {
  constructor() {
    super(`Saved themes cannot exceed ${MAX_SAVED_THEMES}`)
    this.name = 'TooManyThemesError'
  }
}

export class UnknownThemeError extends Error {
  constructor(themeId: string) {
    super(`Theme ${themeId} is not saved`)
    this.name = 'UnknownThemeError'
  }
}

const savedThemeIdPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

// the site's own themes have names for ids, and which of those exist only the site knows
export function isSavedThemeId(themeId: string): boolean {
  return savedThemeIdPattern.test(themeId)
}

export interface ThemesStore {
  read(accountId: string): Promise<AccountThemes>
  // adds the theme, or replaces the one the account saved under its id. a theme deleted on another device in between
  // comes back, because someone just pressed save on it
  save(accountId: string, theme: SavedTheme): Promise<void>
  // a deleted theme can't stay the selected one
  delete(accountId: string, themeId: string): Promise<void>
  // refuses a saved theme's id once that theme is gone
  select(accountId: string, themeId: string): Promise<void>
}

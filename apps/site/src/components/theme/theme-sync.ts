import type { AccountThemesContract } from '@brawltome/contracts'
import { defaultThemeId, themePresets } from './theme-palettes'
import type { SavedTheme, ThemeChoice } from './theme-storage'
import { maximumSavedThemes } from './theme-storage'

export type ThemeWrite =
  | { kind: 'save'; theme: SavedTheme }
  | { kind: 'delete'; id: string }
  | { kind: 'select'; id: string }

function isPreset(id: string): boolean {
  return themePresets.some((preset) => preset.id === id)
}

function toSavedTheme({ id, name, page, accent }: AccountThemesContract['saved'][number]): SavedTheme {
  return { id, name, colours: { page, accent } }
}

function hasTheme(themes: SavedTheme[], id: string): boolean {
  return themes.some((theme) => theme.id === id)
}

function hasSameTheme(themes: SavedTheme[], { id, name, colours }: SavedTheme): boolean {
  const known = themes.find((theme) => theme.id === id)

  return known?.name === name && known.colours.page === colours.page && known.colours.accent === colours.accent
}

export type MergedThemes = { browser: ThemeChoice; agreed: ThemeChoice }

// the account's themes with what changed in this browser on top. agreed is what the two last had in common, null in a
// browser that never met an account
export function mergeAccountThemes(
  browser: ThemeChoice,
  agreed: ThemeChoice | null,
  account: AccountThemesContract,
): MergedThemes {
  const agreedThemes = agreed?.saved ?? []
  const accountThemes = account.saved.map(toSavedTheme)
  const changedHere = browser.saved.filter((theme) => !hasSameTheme(agreedThemes, theme))
  const isDeletedHere = ({ id }: SavedTheme) => hasTheme(agreedThemes, id) && !hasTheme(browser.saved, id)

  const kept = accountThemes
    .filter((theme) => !isDeletedHere(theme))
    .map((theme) => changedHere.find(({ id }) => id === theme.id) ?? theme)

  // an unchanged theme the account no longer has was deleted on another device, so it isn't among these
  const onlyHere = changedHere.filter(({ id }) => !hasTheme(accountThemes, id))
  const saved = [...kept, ...onlyHere]
  const isKnown = (id: string) => isPreset(id) || hasTheme(saved, id)

  const accountActiveId =
    account.selectedId !== null && isKnown(account.selectedId) ? account.selectedId : defaultThemeId

  const isChosenHere = agreed ? browser.activeId !== agreed.activeId : account.selectedId === null
  const activeId = isChosenHere && isKnown(browser.activeId) ? browser.activeId : accountActiveId

  return { browser: { saved, activeId }, agreed: { saved: accountThemes, activeId: accountActiveId } }
}

// what the account still has to be told, deletes first because they make room
export function writesToAccount(browser: ThemeChoice, agreed: ThemeChoice): ThemeWrite[] {
  const deleted = agreed.saved.filter(({ id }) => !hasTheme(browser.saved, id))
  const left = agreed.saved.filter(({ id }) => hasTheme(browser.saved, id))
  const edited = browser.saved.filter((theme) => hasTheme(left, theme.id) && !hasSameTheme(left, theme))
  const made = browser.saved.filter(({ id }) => !hasTheme(left, id)).slice(0, maximumSavedThemes - left.length)
  const isOnAccount = isPreset(browser.activeId) || hasTheme([...left, ...made], browser.activeId)

  const writes: ThemeWrite[] = [
    ...deleted.map(({ id }) => ({ kind: 'delete' as const, id })),
    ...[...edited, ...made].map((theme) => ({ kind: 'save' as const, theme })),
  ]

  if (browser.activeId !== agreed.activeId && isOnAccount) {
    writes.push({ kind: 'select', id: browser.activeId })
  }

  return writes
}

export function afterWrite(agreed: ThemeChoice, write: ThemeWrite): ThemeChoice {
  switch (write.kind) {
    case 'save': {
      const { theme } = write
      const others = agreed.saved.filter(({ id }) => id !== theme.id)

      return { ...agreed, saved: [...others, theme] }
    }

    case 'delete':
      return { ...agreed, saved: agreed.saved.filter(({ id }) => id !== write.id) }
    case 'select':
      return { ...agreed, activeId: write.id }
  }
}

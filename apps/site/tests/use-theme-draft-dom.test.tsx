import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { ThemePicker } from '../src/components/theme/ThemePicker'
import { presetColours, themePresets, themeVariables, tokensFromColours } from '../src/components/theme/theme-palettes'
import type { SavedTheme } from '../src/components/theme/theme-storage'
import { activeThemeStorageKey, readSavedThemes, savedThemesStorageKey } from '../src/components/theme/theme-storage'
import type { ThemeDrafting } from '../src/components/theme/use-theme-draft'
import { useThemeDraft } from '../src/components/theme/use-theme-draft'

const mine = { id: 'mine', name: 'Mine', colours: { page: '#101010', accent: '#ffc799' } }
const vesper = themePresets.find(({ id }) => id === 'vesper') ?? themePresets[0]

let drafting: ThemeDrafting
let root: Root

function Editor({ onRender }: { onRender: (latest: ThemeDrafting) => void }) {
  onRender(useThemeDraft())

  return null
}

function keepDrafting(latest: ThemeDrafting): void {
  drafting = latest
}

function mount(): void {
  root = createRoot(document.createElement('div'))
  act(() => root.render(<Editor onRender={keepDrafting} />))
}

function storedThemes(): SavedTheme[] {
  return readSavedThemes(localStorage.getItem(savedThemesStorageKey))
}

function shownPageColour(): string {
  return document.documentElement.style.getPropertyValue('--color-ink')
}

function showStored(theme: SavedTheme): void {
  const variables = themeVariables(tokensFromColours(theme.colours))

  localStorage.setItem(activeThemeStorageKey, JSON.stringify({ id: theme.id, variables }))
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterEach(() => {
  act(() => root.unmount())
  localStorage.clear()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('the picker', () => {
  test('shows a theme that is not the chosen one as soon as it is edited', () => {
    const violet = { ...mine, colours: { page: '#201a30', accent: '#ffc799' } }
    const host = document.createElement('div')

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([violet]))
    document.body.append(host)
    root = createRoot(host)
    act(() => root.render(<ThemePicker />))
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Edit Mine"]')?.click())

    expect(shownPageColour()).toBe('#201a30')
  })
})

describe('a theme draft', () => {
  test('a new theme starts as a copy of the shown preset and nothing is stored', () => {
    showStored({ id: 'vesper', name: 'Vesper', colours: presetColours(vesper) })
    mount()
    act(() => drafting.startNew())

    expect(drafting.draft?.theme.name).toBe('Vesper 2')
    expect(drafting.draft?.theme.colours).toEqual(presetColours(vesper))
    expect(storedThemes()).toEqual([])
  })

  test('a change shows on the page and still stores nothing', () => {
    mount()
    act(() => drafting.startNew())

    const theme = drafting.draft?.theme ?? mine

    act(() => drafting.change({ ...theme, colours: { page: '#201a30', accent: '#ffc799' } }))

    expect(shownPageColour()).toBe('#201a30')
    expect(storedThemes()).toEqual([])
  })

  test('cancel puts the shown theme back and stores nothing', () => {
    mount()
    act(() => drafting.startNew())
    act(() => drafting.change({ ...mine, colours: { page: '#201a30', accent: '#ffc799' } }))
    act(() => drafting.cancel())

    expect(drafting.draft).toBeNull()
    expect(shownPageColour()).toBe('')
    expect(storedThemes()).toEqual([])
  })

  test('save stores the draft once, under a name no other theme has', () => {
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([mine]))
    mount()
    act(() => drafting.startNew())

    const theme = drafting.draft?.theme ?? mine

    act(() => drafting.change({ ...theme, name: 'Mine' }))
    act(() => drafting.save())

    expect(storedThemes()).toEqual([mine, { ...theme, name: 'Mine 2' }])
    expect(localStorage.getItem(activeThemeStorageKey)).toContain(theme.id)
  })

  test('a pasted tab in the name becomes a space, which the account takes', () => {
    mount()
    act(() => drafting.startNew())
    act(() => drafting.change({ ...mine, name: 'Night\tsky' }))
    act(() => drafting.save())

    expect(storedThemes()[0]?.name).toBe('Night sky')
  })

  test('a deleted theme comes back with its id, and shown again if it was', () => {
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([mine]))
    showStored(mine)
    mount()
    act(() => drafting.startEdit(mine))
    act(() => drafting.remove())

    expect(storedThemes()).toEqual([])
    expect(localStorage.getItem(activeThemeStorageKey)).toBeNull()
    expect(drafting.deleted?.theme).toEqual(mine)

    act(() => drafting.undoDelete())

    expect(storedThemes()).toEqual([mine])
    expect(localStorage.getItem(activeThemeStorageKey)).toContain('mine')
  })

  test('a deleted theme that was not shown comes back without being shown', () => {
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([mine]))
    mount()
    act(() => drafting.startEdit(mine))
    act(() => drafting.remove())
    act(() => drafting.undoDelete())

    expect(storedThemes()).toEqual([mine])
    expect(localStorage.getItem(activeThemeStorageKey)).toBeNull()
  })

  test('deleting drops the edit and removes the theme as it was stored', () => {
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([mine]))
    mount()
    act(() => drafting.startEdit(mine))
    act(() => drafting.change({ ...mine, name: 'Half typed' }))
    act(() => drafting.remove())

    expect(drafting.deleted?.theme.name).toBe('Mine')
  })
})

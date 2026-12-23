import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { themePresets, themeVariables, tokensFromColours } from '../src/components/theme/theme-palettes'
import { activeThemeStorageKey, savedThemesStorageKey } from '../src/components/theme/theme-storage'
import { useThemes } from '../src/components/theme/use-themes'

type Themes = ReturnType<typeof useThemes>

const savedTheme = { id: 'mine', name: 'Mine', colours: { page: '#101010', accent: '#ffc799' } }
const defaultTokens = themePresets[0].tokens

let themes: Themes
let root: Root

function Picker({ onRender }: { onRender: (latest: Themes) => void }) {
  onRender(useThemes())

  return null
}

function keepThemes(latest: Themes): void {
  themes = latest
}

function mount(): void {
  root = createRoot(document.createElement('div'))
  act(() => root.render(<Picker onRender={keepThemes} />))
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

describe('the theme picker', () => {
  test('shows the stored themes and the active one', () => {
    const variables = themeVariables(tokensFromColours(savedTheme.colours))

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme]))
    localStorage.setItem(activeThemeStorageKey, JSON.stringify({ id: 'mine', variables }))
    mount()

    expect(themes.savedThemes).toEqual([savedTheme])
    expect(themes.activeId).toBe('mine')
  })

  test('a saved theme joins the others and becomes the active one', () => {
    mount()

    expect(themes.activeId).toBe('slate')

    act(() => themes.saveTheme(savedTheme))

    expect(themes.savedThemes).toEqual([savedTheme])
    expect(themes.activeId).toBe('mine')
  })

  test('saving a known theme again changes it in place', () => {
    const other = { ...savedTheme, id: 'other', name: 'Other' }
    const renamed = { ...savedTheme, name: 'Renamed' }

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme, other]))
    mount()
    act(() => themes.saveTheme(renamed))

    expect(themes.savedThemes).toEqual([renamed, other])
  })

  test('a kept theme joins the others without being shown', () => {
    mount()
    act(() => themes.keepTheme(savedTheme))

    expect(themes.savedThemes).toEqual([savedTheme])
    expect(themes.activeId).toBe('slate')
  })

  test('deleting a theme that is not shown leaves the shown one', () => {
    const other = { ...savedTheme, id: 'other', name: 'Other' }

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme, other]))
    mount()
    act(() => themes.activate('mine', tokensFromColours(savedTheme.colours)))
    act(() => themes.deleteTheme('other', defaultTokens))

    expect(themes.savedThemes).toEqual([savedTheme])
    expect(themes.activeId).toBe('mine')
  })

  test('a save keeps what another tab stored meanwhile', () => {
    const other = { ...savedTheme, id: 'other', name: 'Other' }

    mount()
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([other]))
    act(() => themes.saveTheme(savedTheme))

    expect(themes.savedThemes).toEqual([other, savedTheme])
  })

  test('a delete keeps what another tab stored meanwhile', () => {
    const other = { ...savedTheme, id: 'other', name: 'Other' }

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme]))
    mount()
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme, other]))
    act(() => themes.deleteTheme('mine', defaultTokens))

    expect(themes.savedThemes).toEqual([other])
  })

  test('follows the theme another tab chose', () => {
    const variables = themeVariables(tokensFromColours(savedTheme.colours))

    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme]))
    mount()
    localStorage.setItem(activeThemeStorageKey, JSON.stringify({ id: 'mine', variables }))
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: activeThemeStorageKey })))

    expect(themes.activeId).toBe('mine')
    expect(document.documentElement.style.getPropertyValue('--color-ink')).toBe(savedTheme.colours.page)
  })

  test('shows what another tab stored', () => {
    mount()
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme]))
    act(() => void window.dispatchEvent(new Event('storage')))

    expect(themes.savedThemes).toEqual([savedTheme])
  })

  test('deleting the active theme goes back to the default', () => {
    localStorage.setItem(savedThemesStorageKey, JSON.stringify([savedTheme]))
    mount()
    act(() => themes.activate('mine', tokensFromColours(savedTheme.colours)))

    expect(themes.activeId).toBe('mine')

    act(() => themes.deleteTheme('mine', defaultTokens))

    expect(themes.savedThemes).toEqual([])
    expect(themes.activeId).toBe('slate')
    expect(localStorage.getItem(activeThemeStorageKey)).toBeNull()
  })
})

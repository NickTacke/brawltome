import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { themePresets, themeVariables, tokensFromColours } from '../src/components/theme/theme-palettes'
import { activeThemeStorageKey, savedThemesStorageKey } from '../src/components/theme/theme-storage'
import { useThemes } from '../src/components/theme/use-themes'

// the picker's themes in a browser-like dom, read from and written to local storage

type Themes = ReturnType<typeof useThemes>

const savedTheme = { id: 'mine', name: 'Mine', colours: { page: '#101010', accent: '#ffc799' } }
const defaultTokens = themePresets[0].tokens

// the hook's latest result, as the component last rendered it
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

  test('a new theme is saved and becomes the active one', () => {
    mount()

    expect(themes.activeId).toBe('slate')

    act(() => themes.createTheme())

    expect(themes.savedThemes).toHaveLength(1)
    expect(themes.activeId).toBe(themes.savedThemes[0]?.id)
    expect(localStorage.getItem(savedThemesStorageKey)).toContain('Theme 1')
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

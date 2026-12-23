import { describe, expect, test } from 'bun:test'
import type { AccountThemesContract } from '@brawltome/contracts'
import type { SavedTheme, ThemeChoice } from '../src/components/theme/theme-storage'
import type { ThemeWrite } from '../src/components/theme/theme-sync'
import { afterWrite, mergeAccountThemes, writesToAccount } from '../src/components/theme/theme-sync'

const theme = (id: string, name = id): SavedTheme => ({ id, name, colours: { page: '#101010', accent: '#ffc799' } })
const choice = (saved: SavedTheme[], activeId = 'slate'): ThemeChoice => ({ saved, activeId })

const emptyAccount: AccountThemesContract = { selectedId: null, saved: [] }

function account(saved: SavedTheme[], selectedId: string | null = null): AccountThemesContract {
  return { selectedId, saved: saved.map(({ id, name, colours }) => ({ id, name, ...colours })) }
}

function applyWrite(target: AccountThemesContract, write: ThemeWrite): AccountThemesContract {
  const next = afterWrite(
    {
      saved: target.saved.map(({ id, name, page, accent }) => ({ id, name, colours: { page, accent } })),
      activeId: '',
    },
    write,
  )

  const isSelectedGone = write.kind === 'delete' && write.id === target.selectedId
  const selectedId = isSelectedGone ? null : target.selectedId

  return account(next.saved, write.kind === 'select' ? write.id : selectedId)
}

// a page load: the browser takes over the account's themes and sends what it still has to say
function load(browser: { themes: ThemeChoice; agreed: ThemeChoice | null }, stored: AccountThemesContract) {
  const merged = mergeAccountThemes(browser.themes, browser.agreed, stored)
  let agreed = merged.agreed
  let next = stored

  for (const write of writesToAccount(merged.browser, agreed)) {
    agreed = afterWrite(agreed, write)
    next = applyWrite(next, write)
  }

  return { browser: { themes: merged.browser, agreed }, account: next }
}

describe('a browser that meets the account for the first time', () => {
  test('brings the themes it made and the one it shows', () => {
    const night = theme('night')
    const { browser, account: stored } = load({ themes: choice([night], 'night'), agreed: null }, emptyAccount)

    expect(stored).toEqual(account([night], 'night'))
    expect(browser.themes).toEqual(choice([night], 'night'))
  })

  test('takes over the themes and the choice the account has', () => {
    const night = theme('night')
    const { browser, account: stored } = load({ themes: choice([]), agreed: null }, account([night], 'night'))

    expect(browser.themes).toEqual(choice([night], 'night'))
    expect(stored).toEqual(account([night], 'night'))
  })

  test('adds its own themes and still shows what the account chose', () => {
    const night = theme('night')
    const dawn = theme('dawn')

    const { browser, account: stored } = load(
      { themes: choice([dawn], 'dawn'), agreed: null },
      account([night], 'night'),
    )

    expect(browser.themes).toEqual(choice([night, dawn], 'night'))
    expect(stored).toEqual(account([night, dawn], 'night'))
  })

  test('keeps a theme the account has no room for', () => {
    const full = Array.from({ length: 8 }, (_, index) => theme(`t${index}`))
    const extra = theme('extra')
    const { browser, account: stored } = load({ themes: choice([extra], 'extra'), agreed: null }, account(full))

    expect(browser.themes.saved).toEqual([...full, extra])
    expect(stored).toEqual(account(full))
  })
})

describe('a browser that knows the account', () => {
  const night = theme('night')
  const dawn = theme('dawn')

  test('has nothing to send when nothing changed', () => {
    expect(writesToAccount(choice([night], 'night'), choice([night], 'night'))).toEqual([])
  })

  test('takes over an edit and a choice made elsewhere', () => {
    const renamed = theme('night', 'Renamed')
    const known = choice([night], 'night')
    const { browser, account: stored } = load({ themes: known, agreed: known }, account([renamed, dawn], 'dawn'))

    expect(browser.themes).toEqual(choice([renamed, dawn], 'dawn'))
    expect(stored).toEqual(account([renamed, dawn], 'dawn'))
  })

  test('drops a theme that was deleted elsewhere instead of bringing it back', () => {
    const known = choice([night, dawn], 'night')
    const { browser, account: stored } = load({ themes: known, agreed: known }, account([dawn]))

    expect(browser.themes).toEqual(choice([dawn]))
    expect(stored).toEqual(account([dawn]))
  })

  test('sends a delete, an edit and a choice that did not arrive before', () => {
    const renamed = theme('dawn', 'Renamed')
    const agreed = choice([night, dawn], 'night')
    const offline = { themes: choice([renamed], 'vesper'), agreed }
    const { browser, account: stored } = load(offline, account([night, dawn], 'night'))

    expect(browser.themes).toEqual(choice([renamed], 'vesper'))
    expect(stored).toEqual(account([renamed], 'vesper'))
  })

  // the edit isn't on the account yet, but the theme is, and the visitor wants it gone
  test('deletes a theme whose last edit never arrived', () => {
    const offline = { themes: choice([]), agreed: choice([night]) }

    expect(load(offline, account([night])).account.saved).toEqual([])
  })

  test('deletes before it saves, so a full account has room', () => {
    const full = Array.from({ length: 8 }, (_, index) => theme(`t${index}`))
    const swapped = [...full.slice(1), theme('new')]
    const writes = writesToAccount(choice(swapped), choice(full))

    expect(writes.map(({ kind }) => kind)).toEqual(['delete', 'save'])
  })

  test('shows nothing of the account that was signed in before', () => {
    const known = choice([night], 'night')
    const { browser, account: stored } = load({ themes: known, agreed: known }, account([dawn], 'dawn'))

    expect(browser.themes).toEqual(choice([dawn], 'dawn'))
    expect(stored).toEqual(account([dawn], 'dawn'))
  })
})

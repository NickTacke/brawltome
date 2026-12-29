import { afterEach, describe, expect, jest, test } from 'bun:test'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { DesktopAppPage } from '../src/components/desktop-app/DesktopAppPage'
import { sceneMs } from '../src/components/desktop-app/use-scenes'
import { installDomRoot } from './dom'

const windowsAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0'
const phoneAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/604.1'

const page = installDomRoot({ settings: { navigator: { userAgent: windowsAgent } } })
const publicFolder = path.join(import.meta.dir, '../public')

async function openPage() {
  await act(async () => page.root.render(<DesktopAppPage />))
}

function findButton(label: string): HTMLButtonElement {
  const found = [...page.container.querySelectorAll('button')].find(
    (button) => (button.getAttribute('aria-label') ?? button.textContent) === label,
  )

  if (found === undefined) {
    throw new Error(`the page has no button ${label}`)
  }

  return found
}

async function press(label: string) {
  await act(async () => findButton(label).click())
}

function shownCards(): HTMLElement {
  const cards = page.container.querySelector<HTMLElement>('[data-banner]')

  if (cards === null) {
    throw new Error('the page shows no cards')
  }

  return cards
}

function findWindow(): HTMLElement {
  const spotButton = page.container.querySelector('[aria-label^="Overlay spot: "]')
  const appWindow = spotButton?.closest<HTMLElement>('[data-app-window]')

  if (!appWindow) {
    throw new Error('the page has no window of the app')
  }

  return appWindow
}

function shownMatches(): string[] {
  return [...findWindow().querySelectorAll('[data-match]')].map((match) => match.textContent ?? '')
}

function shownScene(): string {
  return (
    page.container
      .querySelector('[aria-label^="2v2"][aria-pressed="true"], [aria-label^="1v1"][aria-pressed="true"]')
      ?.getAttribute('aria-label') ?? ''
  )
}

async function pressKey(key: string) {
  await act(async () => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
}

async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms)
  })
}

function setReducedMotion(isReduced: boolean) {
  window.matchMedia = (() => ({ matches: isReduced })) as unknown as typeof window.matchMedia
}

function pictures(within: Element): string[] {
  return [...within.querySelectorAll('img')].map((picture) => picture.getAttribute('src') ?? '')
}

function bannersOnCards(): string[] {
  return pictures(shownCards()).filter((picture) => picture.startsWith('/images/banners/'))
}

describe('the windows app page', () => {
  test('downloads the installer of the newest release', async () => {
    await openPage()

    const links = [...page.container.querySelectorAll('a')].map((link) => link.getAttribute('href'))

    expect(new Set(links)).toEqual(
      new Set(['https://github.com/NickTacke/brawltome/releases/latest/download/BrawlTome-Setup.exe']),
    )
  })

  test('says how to get past the warning of windows once the download starts', async () => {
    await openPage()
    expect(page.container.textContent).not.toContain('Run anyway')

    const [download] = page.container.querySelectorAll('a')

    download?.addEventListener('click', (event) => event.preventDefault())

    await act(async () => download?.click())

    expect(page.container.textContent).toContain('More info')
    expect(page.container.textContent).toContain('Run anyway')
  })

  test('has no download on a device the app is not for', async () => {
    Object.defineProperty(navigator, 'userAgent', { value: phoneAgent, configurable: true })
    await openPage()
    Object.defineProperty(navigator, 'userAgent', { value: windowsAgent, configurable: true })

    expect(page.container.querySelector('a')).toBeNull()
    expect(page.container.textContent).toContain('on your PC')
  })

  test('has every picture of the game it shows', async () => {
    await openPage()

    const ofTheGame = pictures(page.container).filter((picture) => picture.startsWith('/images/app/'))

    expect(ofTheGame).toHaveLength(4)
    expect(ofTheGame.filter((picture) => !existsSync(path.join(publicFolder, picture)))).toEqual([])
  })

  test('plays in the rank the visitor picks, in the cards and in the window', async () => {
    await openPage()
    await press('Gold')

    const banners = bannersOnCards()

    expect(banners.length).toBeGreaterThan(0)
    expect(banners.every((banner) => /gold/i.test(banner))).toBe(true)
    expect(page.container.textContent).not.toContain('Platinum')
  })

  test('lists a match from its loading screen and adds the result at its end', async () => {
    await openPage()
    expect(shownMatches().slice(0, 2)).toEqual(['tamago + Brisk2v2now', 'LSorrel−116m'])

    await press('2v2 ends')

    expect(shownCards().textContent).toContain('Won')
    expect(shownMatches().slice(0, 2)).toEqual(['Wtamago + Brisk2v2+265m', 'LSorrel−1111m'])

    await press('1v1 loads')

    expect(shownMatches().slice(0, 3)).toEqual(['Vexleynow', 'Wtamago + Brisk2v2+268m', 'LSorrel−1114m'])
  })

  test("moves the window's Elo by the 1v1 only", async () => {
    await openPage()
    await press('2v2 ends')
    expect(findWindow().textContent).toContain('1842Elo')

    await press('1v1 ends')
    expect(findWindow().textContent).toContain('1864Elo')
    expect(findWindow().textContent).toContain('3W 1L')
  })

  test('puts the cards in the third of the screen that is picked, and shows that part of it', async () => {
    await openPage()
    expect(shownCards().dataset.banner).toBe('right')

    await press('Overlay spot: Middle right')
    await press('Bottom left')

    const screen = shownCards().parentElement

    expect(shownCards().dataset.banner).toBe('left')
    expect(shownCards().style.bottom).not.toBe('')
    expect(shownCards().style.left).not.toBe('')
    expect(screen?.style.getPropertyValue('--pan-x')).toBe('0')
    expect(screen?.style.getPropertyValue('--pan-y')).toBe('1')
  })

  test('picks a spot with the keyboard and goes on from the button', async () => {
    await openPage()
    await press('Overlay spot: Middle right')
    expect(document.activeElement?.textContent).toBe('Middle right')

    await pressKey('ArrowDown')
    expect(document.activeElement?.textContent).toBe('Bottom left')

    await pressKey('ArrowUp')
    expect(document.activeElement?.textContent).toBe('Middle right')

    await pressKey('End')
    await act(async () => (document.activeElement as HTMLElement).click())
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Overlay spot: Bottom right')

    await press('Overlay spot: Bottom right')
    await pressKey('Escape')
    expect(page.container.querySelector('[role="listbox"]')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Overlay spot: Bottom right')
  })
})

describe('the scenes on the windows app page', () => {
  afterEach(() => {
    jest.useRealTimers()
    setReducedMotion(false)
  })

  test('play in a loop', async () => {
    jest.useFakeTimers()
    await openPage()

    const played = [shownScene()]

    for (let scene = 0; scene < 4; scene += 1) {
      await wait(sceneMs)
      played.push(shownScene())
    }

    expect(played).toEqual(['2v2 loads', '2v2 ends', '1v1 loads', '1v1 ends', '2v2 loads'])
  })

  test('stay on the one the visitor picks', async () => {
    jest.useFakeTimers()
    await openPage()
    await press('1v1 ends')
    await wait(3 * sceneMs)

    expect(shownScene()).toBe('1v1 ends')
  })

  test('look the opponent up while a match loads', async () => {
    jest.useFakeTimers()
    await openPage()
    await press('1v1 loads')
    expect(shownCards().textContent).not.toContain('57%')

    await wait(sceneMs)

    expect(shownCards().textContent).toContain('57%')
  })

  test("wait for a team's rank while a 2v2 loads", async () => {
    jest.useFakeTimers()
    await openPage()
    await press('1v1 loads')
    await press('2v2 loads')

    // the teammate's rank is known at once
    expect(bannersOnCards()).toHaveLength(1)
    expect(shownCards().textContent).not.toContain('54%')

    await wait(sceneMs)

    expect(bannersOnCards()).toHaveLength(2)
    expect(shownCards().textContent).toContain('54%')
  })

  test('do not play for a visitor who wants less motion', async () => {
    jest.useFakeTimers()
    setReducedMotion(true)
    await openPage()
    await wait(3 * sceneMs)

    expect(shownScene()).toBe('2v2 loads')
  })

  test('start on the server with a match that is looked up', () => {
    const html = renderToString(<DesktopAppPage />)

    expect(html).toContain('tamago')
    expect(html).toContain('/images/app/loading-2v2.webp')
    expect(html).toContain('54')
  })
})

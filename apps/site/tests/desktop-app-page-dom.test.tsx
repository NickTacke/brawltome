import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { act } from 'react'
import { DesktopAppPage } from '../src/components/desktop-app/DesktopAppPage'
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

function pictures(within: Element): string[] {
  return [...within.querySelectorAll('img')].map((picture) => picture.getAttribute('src') ?? '')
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

    const banners = pictures(shownCards()).filter((picture) => /banner/i.test(picture))

    expect(banners.length).toBeGreaterThan(0)
    expect(banners.every((banner) => /gold/i.test(banner))).toBe(true)
    expect(page.container.textContent).not.toContain('Platinum')
  })

  test('shows the result of a match in the window once its results are up', async () => {
    await openPage()
    expect(page.container.textContent).not.toContain('tamago + Brisk')

    await press('2v2 ends')

    expect(shownCards().textContent).toContain('Won')
    expect(page.container.textContent).toContain('tamago + Brisk2v2')
  })

  test('moves the cards to the picked spot, with the banner on the side of the screen edge', async () => {
    await openPage()
    expect(shownCards().dataset.banner).toBe('right')

    await press('Overlay spot: Middle right')
    await press('Top left')

    expect(shownCards().dataset.banner).toBe('left')
    expect(findButton('Overlay spot: Top left')).toBeDefined()
  })
})

import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { DesktopAppPage } from '../src/components/desktop-app/DesktopAppPage'

const page = renderToStaticMarkup(<DesktopAppPage />)
const publicFolder = path.join(import.meta.dir, '../public')

describe('the windows app page', () => {
  test('downloads the installer of the newest release', () => {
    expect(page).toContain('href="https://github.com/NickTacke/brawltome/releases/latest/download/BrawlTome-Setup.exe"')
  })

  test('has every picture it shows', () => {
    const pictures = [...page.matchAll(/<img[^>]* src="([^"]+)"/g)].map((match) => match[1] ?? '')

    expect(pictures.length).toBeGreaterThan(0)
    expect(pictures.filter((picture) => !existsSync(path.join(publicFolder, picture)))).toEqual([])
  })

  test('tells visitors how to get past the warning windows shows', () => {
    expect(page).toContain('More info')
    expect(page).toContain('Run anyway')
  })
})

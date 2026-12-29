import { afterEach, describe, expect, test } from 'bun:test'
import { appHintBootScript, endAppHint } from '../src/components/desktop-app/app-hint'
import { installDom } from './dom'

installDom()

const windowsAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0'
const macAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140.0.0.0'

// as a page load does, before anything is drawn
function loadPage(userAgent: string) {
  delete document.documentElement.dataset.appHint
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true })
  new Function(appHintBootScript)()
}

const isHintOn = () => document.documentElement.hasAttribute('data-app-hint')

describe('the line about the windows app on player pages', () => {
  afterEach(() => localStorage.clear())

  test('is there on Windows only', () => {
    loadPage(windowsAgent)
    expect(isHintOn()).toBe(true)

    loadPage(macAgent)
    expect(isHintOn()).toBe(false)
  })

  test("goes away for good once the app's page was open", () => {
    loadPage(windowsAgent)
    endAppHint()
    expect(isHintOn()).toBe(false)

    loadPage(windowsAgent)
    expect(isHintOn()).toBe(false)
  })
})

import { describe, expect, test } from 'bun:test'
import { createMissingFileReload } from '../src/components/errors/missing-file-reload'

const missingInSafari = new TypeError('Importing a module script failed.')
const missingInChrome = new TypeError('Failed to fetch dynamically imported module: https://brawltome.app/assets/a.js')

// a tab across its reloads: each load starts the page's scripts anew, the storage stays
function tab() {
  let saved: string | null = null
  let now = 1_000_000
  const delays: number[] = []

  function load() {
    return createMissingFileReload({
      readReloadTimes: () => saved,
      saveReloadTimes: (times) => {
        saved = times
      },
      now: () => now,
      currentPage: () => '/player/7',
      schedule: (reload, delayMs) => {
        delays.push(delayMs)
        reload()
      },
      reload: () => undefined,
    })
  }

  return { delays, load, wait: (ms: number) => (now += ms) }
}

describe('a page whose file is missing', () => {
  test('reloads right away, and once more after a deploy had time to finish', () => {
    const { delays, load } = tab()

    load()(missingInSafari)
    load()(missingInChrome)

    expect(delays).toEqual([0, 5_000])
  })

  test('stops there, so it never reloads in a loop', () => {
    const { delays, load } = tab()

    for (let count = 0; count < 5; count += 1) {
      load()(missingInSafari)
    }

    expect(delays).toHaveLength(2)
  })

  test('reloads again for a later deploy', () => {
    const { delays, load, wait } = tab()

    load()(missingInSafari)
    wait(600_000)
    load()(missingInSafari)

    expect(delays).toEqual([0, 0])
  })

  test('stops as well when each load takes a minute to fail', () => {
    const { delays, load, wait } = tab()

    for (let count = 0; count < 5; count += 1) {
      load()(missingInSafari)
      wait(61_000)
    }

    expect(delays).toHaveLength(2)
  })

  test('leaves a visitor alone who went to another page before the reload', () => {
    let page = '/player/7'
    let reloads = 0
    const waiting: Array<() => void> = []

    const reloadWhenFileIsMissing = createMissingFileReload({
      readReloadTimes: () => null,
      saveReloadTimes: () => undefined,
      now: () => 1_000_000,
      currentPage: () => page,
      schedule: (reload) => waiting.push(reload),
      reload: () => {
        reloads += 1
      },
    })

    reloadWhenFileIsMissing(missingInSafari)
    page = '/leaderboard'
    waiting.forEach((reload) => reload())

    expect(reloads).toBe(0)

    // a file missing there is a new problem
    reloadWhenFileIsMissing(missingInSafari)
    waiting.at(-1)?.()

    expect(reloads).toBe(1)
  })

  test('reloads once for the same error in several boundaries', () => {
    const { delays, load } = tab()
    const reloadWhenFileIsMissing = load()

    reloadWhenFileIsMissing(missingInSafari)
    reloadWhenFileIsMissing(missingInSafari)

    expect(delays).toEqual([0])
  })

  test('leaves every other error alone', () => {
    const { delays, load } = tab()

    load()(new Error('the player could not be read'))
    load()('Importing a module script failed.')

    expect(delays).toEqual([])
  })

  test('does not reload when the tab cannot remember that it did', () => {
    const delays: number[] = []

    const reloadWhenFileIsMissing = createMissingFileReload({
      readReloadTimes: () => null,
      saveReloadTimes: () => {
        throw new Error('storage is blocked')
      },
      now: () => 1_000_000,
      currentPage: () => '/player/7',
      schedule: (_, delayMs) => delays.push(delayMs),
      reload: () => undefined,
    })

    reloadWhenFileIsMissing(missingInSafari)

    expect(delays).toEqual([])
  })
})

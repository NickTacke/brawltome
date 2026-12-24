import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { SessionList } from '../src/components/matches/list/SessionList'
import type { ListMatch } from '../src/components/matches/matches-model'
import { routeTree } from '../src/routeTree.gen'

const now = new Date(2026, 11, 22, 22, 30)
const you = 10

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function playerOf(brawlhallaId: number, isWinner: boolean): ListMatch['players'][number] {
  return {
    slot: brawlhallaId,
    brawlhallaId,
    name: `player ${brawlhallaId}`,
    team: 0,
    legendId: 1,
    legendName: 'Kor',
    legendKey: 'kor',
    kos: 0,
    deaths: isWinner ? 1 : 3,
    damageDealt: 100,
    score: null,
    isWinner,
  }
}

// a match of three minutes, by when it ended
function matchEnding(endedAt: Date | null): ListMatch {
  return {
    id: `m${endedAt?.getTime() ?? 'unknown'}`,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 180_000,
    parsedAt: now.toISOString(),
    playedAt: null,
    arrivedAt: endedAt?.toISOString() ?? null,
    mapPictureUrl: null,
    players: [playerOf(you, true), playerOf(20, false)],
  }
}

function listOf(matches: ListMatch[], isCut: boolean) {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return (
    <RouterContextProvider router={router}>
      <SessionList matches={matches} yourId={you} now={now} isCut={isCut} />
    </RouterContextProvider>
  )
}

async function headsOf(matches: ListMatch[], isCut = false): Promise<string[]> {
  await act(async () => root.render(listOf(matches, isCut)))

  return [...container.querySelectorAll('h2')].map((head) =>
    [...head.querySelectorAll('span span')].map((part) => part.textContent).join(' | '),
  )
}

// the test's machine may have either clock
const hour = (hours: number, minutes: number) =>
  new Date(2026, 11, 1, hours, minutes).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ? 'h12' : 'h23',
  })

describe('the head of a session', () => {
  const tonight = [matchEnding(new Date(2026, 11, 22, 21, 43)), matchEnding(new Date(2026, 11, 22, 21, 10))]
  const afterMidnight = matchEnding(new Date(2026, 11, 18, 0, 51))

  test('says its day and its hours', async () => {
    expect(await headsOf(tonight)).toEqual([`Tonight | ${hour(21, 7)} – ${hour(21, 43)}`])
  })

  test('names the day its hours are on, also after midnight', async () => {
    expect(await headsOf([afterMidnight])).toEqual([`Friday | ${hour(0, 48)}`])
  })

  test('keeps quiet about its hours while a match behind Show more may have begun it', async () => {
    expect(await headsOf([...tonight, afterMidnight], true)).toEqual([
      `Tonight | ${hour(21, 7)} – ${hour(21, 43)}`,
      'Friday',
    ])
  })

  test('is its patch when nobody knows, and its lines say no time', async () => {
    await headsOf([matchEnding(null)])

    expect(container.querySelector('h2')?.textContent).toBe('Patch 11.02')
    expect(container.querySelector('li')?.textContent).not.toContain('Patch')
  })

  test('keeps room for the hours on a page from the server, which can’t know the visitor’s clock', () => {
    const html = renderToString(listOf(tonight, false))

    expect(html).toMatch(/min-h-5[^>]*><\/span>/)
    expect(html).not.toContain(' – 21:43')
  })
})

import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { SessionList } from '../src/components/matches/list/SessionList'
import type { ListMatch } from '../src/components/matches/matches-model'
import { routeTree } from '../src/routeTree.gen'
import { installDomRoot } from './dom'
import { matchPlayer, matchSummary } from './match-summary'

const now = new Date(2026, 11, 22, 22, 30)
const you = 10

const dom = installDomRoot()

// a match of three minutes, by when it ended
function matchEnding(endedAt: Date | null): ListMatch {
  const players = [matchPlayer(you), matchPlayer(20, { slot: 2, isWinner: false })]

  return matchSummary(`m${endedAt?.getTime() ?? 'unknown'}`, players, {
    durationMs: 180_000,
    parsedAt: now.toISOString(),
    playedAt: null,
    arrivedAt: endedAt?.toISOString() ?? null,
  })
}

function listOf(matches: ListMatch[], isCut: boolean) {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return (
    <RouterContextProvider router={router}>
      <SessionList matches={matches} yourId={you} now={now} isCut={isCut} showMoreCount={0} />
    </RouterContextProvider>
  )
}

async function headsOf(matches: ListMatch[], isCut = false): Promise<string[]> {
  await act(async () => dom.root.render(listOf(matches, isCut)))

  return [...dom.container.querySelectorAll('h2')].map((head) =>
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

    expect(dom.container.querySelector('h2')?.textContent).toBe('Patch 11.02')
    expect(dom.container.querySelector('li')?.textContent).not.toContain('Patch')
  })

  test('has what they uploaded for others below or above it, under who played it', async () => {
    const [latest, first] = tonight as [ListMatch, ListMatch]

    const onAnAlt = matchSummary('alt', [matchPlayer(70), matchPlayer(80, { slot: 2, isWinner: false })], {
      playedAt: new Date(2026, 11, 20, 20, 0).toISOString(),
    })

    await headsOf([latest, first, onAnAlt, afterMidnight])

    const heads = [...dom.container.querySelectorAll('h2')].map((head) => head.textContent)

    expect(heads).toHaveLength(3)
    expect(heads[0]).toContain('Tonight')
    expect(heads[1]).toContain('Player 70')
    expect(heads[2]).toContain('Friday')
  })

  test('is known whole when older matches of others end the list', async () => {
    const onAnAlt = matchSummary('alt', [matchPlayer(70), matchPlayer(80, { slot: 2, isWinner: false })], {
      playedAt: new Date(2026, 11, 12, 20, 0).toISOString(),
    })

    await headsOf([...tonight, onAnAlt], true)

    expect(dom.container.querySelector('h2')?.textContent).toContain(hour(21, 43))
  })

  test('keeps room for the hours on a page from the server, which can’t know the visitor’s clock', () => {
    const html = renderToString(listOf(tonight, false))

    expect(html).toMatch(/min-h-5[^>]*><\/span>/)
    expect(html).not.toContain(' – 21:43')
  })
})

import { describe, expect, test } from 'bun:test'
import type { InsightSummary, MatchDetailContract, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { leadSamplesFor } from '../src/components/match/lead/lead-samples'
import { MatchHeader } from '../src/components/match/page/header/MatchHeader'
import { exactTimeOf } from '../src/components/match/page/header/PlayedWhen'
import { scoreOf } from '../src/components/match/page/header/score'
import { readMatchStory } from '../src/components/match/page/match-story'
import { placedSidesOf, playersInOrder } from '../src/components/match/places'
import { queueName } from '../src/components/match/queue-name'
import { routeTree } from '../src/routeTree.gen'
import { matchDetailOf, readInsights } from './match-fixtures'

type Change = Partial<SummaryPlayer>
type Fall = { victim: number; timeMs: number }

// the 2v2's four players with what a test needs of them, by slot, and the KOs that matter
function matchOf(changes: Change[], falls: Fall[] = []): MatchInsights {
  const insights = readInsights('doubles-a')

  const players = insights.summary.players
    .slice(0, changes.length)
    .map((player, index) => ({ ...player, side: player.slot, isWinner: false, ...changes[index] }))

  const kos = falls.map((fall) => ({ ...fall, killer: null, damage: 100 }))

  return { ...insights, summary: { ...insights.summary, players, kos } }
}

const placesOf = (summary: InsightSummary) => placedSidesOf(summary).map(({ side, place }) => [side, place])

// slot 3 won, 1 went out last, then 4 and 2
const freeForAll = matchOf(
  [
    { falls: 3, stocksLeft: 0 },
    { falls: 3, stocksLeft: 0 },
    { falls: 1, stocksLeft: 2, isWinner: true },
    { falls: 3, stocksLeft: 0 },
  ],
  [
    { victim: 1, timeMs: 10_000 },
    { victim: 2, timeMs: 60_000 },
    { victim: 4, timeMs: 90_000 },
    { victim: 1, timeMs: 120_000 },
  ],
)

const timed = matchOf([
  { score: 41, stocksLeft: 0 },
  { score: 89, stocksLeft: 0 },
  { score: 106, stocksLeft: 0, isWinner: true },
  { score: 89, stocksLeft: 0 },
])

type Times = Pick<MatchDetailContract, 'playedAt' | 'arrivedAt'>

async function headerOf(insights: MatchInsights, times: Times = {}): Promise<string> {
  const match = { ...matchDetailOf('doubles-a', { state: 'none', manifestUrl: null, baseUrl: null }), ...times }
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MatchHeader match={match} insights={insights} story={readMatchStory(insights)} replayFile={undefined} />
    </RouterContextProvider>,
  )
}

describe('the places of a match', () => {
  test('in a free for all go by who went out last', () => {
    expect(placesOf(freeForAll.summary)).toEqual([
      [3, 1],
      [1, 2],
      [4, 3],
      [2, 4],
    ])
  })

  test('that was cut short put who still had stocks before who was out, by how often they fell', () => {
    const players = [
      { falls: 2, stocksLeft: 1 },
      { falls: 3, stocksLeft: 0 },
      { falls: 0, stocksLeft: 3, isWinner: true },
      { falls: 1, stocksLeft: 2 },
    ]

    expect(placesOf(matchOf(players, [{ victim: 2, timeMs: 5000 }]).summary)).toEqual([
      [3, 1],
      [4, 2],
      [1, 3],
      [2, 4],
    ])
  })

  test('in a timed match go by the score, and are shared when it is even', () => {
    expect(placesOf(timed.summary)).toEqual([
      [3, 1],
      [2, 2],
      [4, 2],
      [1, 4],
    ])
  })

  test('keep teammates together', () => {
    const { summary } = readInsights('doubles-a')
    const sides = playersInOrder(summary).map(({ side }) => side)

    expect(sides).toEqual([...sides].sort((left, right) => sides.indexOf(left) - sides.indexOf(right)))
    expect(playersInOrder(summary)[0]?.isWinner).toBe(true)
  })
})

describe('the result of a match', () => {
  test('of more than two sides is everybody’s place, the first first', async () => {
    const text = (await headerOf(freeForAll)).replaceAll(/<[^>]+>/g, '|')
    const names = playersInOrder(freeForAll.summary).map(({ name }) => name)

    expect(scoreOf(readMatchStory(freeForAll))).toBeNull()

    expect([...text.matchAll(/\|(\d)\|(st|nd|rd|th)\|/g)].map(([, place, suffix]) => `${place}${suffix}`)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
    ])

    expect(text).toContain('|Places|')

    expect(names.map((name) => text.indexOf(name))).toEqual(
      names.map((name) => text.indexOf(name)).sort((left, right) => left - right),
    )
  })

  test('of a timed one is everybody’s place, as the replay’s corner has the points', async () => {
    const text = (await headerOf(timed)).replaceAll(/<[^>]+>/g, '|')

    expect([...text.matchAll(/\|(\d+)\|/g)].map(([, place]) => place)).toEqual(['1', '2', '2', '4'])
  })

  test('of a timed one between two sides is their places too', async () => {
    const teams = matchOf([
      { side: 1, score: 10 },
      { side: 2, score: 30, isWinner: true },
      { side: 1, score: 12 },
      { side: 2, score: 5, isWinner: true },
    ])

    const text = (await headerOf(teams)).replaceAll(/<[^>]+>/g, '|')

    expect(scoreOf(readMatchStory(teams))).toBeNull()
    expect([...text.matchAll(/\|(\d+)\|/g)].map(([, place]) => place)).toEqual(['1', '2'])
  })

  test('of an uneven one is the stocks each side has left', () => {
    const uneven = matchOf([
      { side: 1, stocksLeft: 0 },
      { side: 2, stocksLeft: 0, isWinner: true },
      { side: 2, stocksLeft: 1, isWinner: true },
      { side: 2, stocksLeft: 0, isWinner: true },
    ])

    expect(scoreOf(readMatchStory(uneven))).toEqual({ won: 1, lost: 0, isDraw: false })
  })

  test('of a draw names no winner', async () => {
    const draw = matchOf([
      { stocksLeft: 0, isWinner: true },
      { stocksLeft: 0, isWinner: true },
    ])

    const header = await headerOf(draw)

    expect(scoreOf(readMatchStory(draw))).toEqual({ won: 3, lost: 3, isDraw: true })
    expect(header).toContain('>Draw<')
    expect(header).not.toContain('>Won<')
    expect(header).not.toContain('text-record-win')
  })
})

describe('the lead', () => {
  test('is only there between two sides that lose stocks', () => {
    const { slot } = readInsights('doubles-a').summary.players[0] ?? { slot: 1 }

    expect(leadSamplesFor(readInsights('doubles-a'), slot).length).toBeGreaterThan(0)
    expect(leadSamplesFor(freeForAll, 1)).toEqual([])
    expect(leadSamplesFor(timed, 1)).toEqual([])
  })
})

describe('what a match is called', () => {
  const custom = (insights: MatchInsights, queue: string, modeName = 'Stock') =>
    queueName({
      ...insights,
      summary: { ...insights.summary, modeName },
      extras: { ...insights.extras, isRanked: false, queue },
    })

  test('has its queue, its mode and how many played', () => {
    expect(queueName(readInsights('doubles-a'))).toBe('Ranked 2v2')
    expect(custom(freeForAll, 'custom')).toBe('Custom FFA')
    expect(custom(timed, 'other', 'Timed')).toBe('Unranked timed FFA')
  })

  test('has the size of each side when they are uneven', () => {
    const uneven = matchOf([{ side: 1 }, { side: 2, isWinner: true }, { side: 2, isWinner: true }])

    expect(custom(uneven, 'custom')).toBe('Custom 2v1')
  })
})

describe('when a match was played', () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000 - 60_000).toISOString()

  async function venueOf(times?: Times): Promise<string | undefined> {
    const text = (await headerOf(readInsights('doubles-a'), times)).replaceAll(/<[^>]+>/g, '')

    return /Ranked 2v2( · (\d+[mhdwy]|now|Patch [\d.]+))?/.exec(text)?.[0]
  }

  test('stands behind its queue, as the lists say it', async () => {
    const { patch } = matchDetailOf('doubles-a', { state: 'none', manifestUrl: null, baseUrl: null })

    expect(await venueOf({ playedAt: hoursAgo(2), arrivedAt: null })).toBe('Ranked 2v2 · 2h')
    expect(await venueOf({ playedAt: null, arrivedAt: hoursAgo(75) })).toBe('Ranked 2v2 · 3d')
    expect(await venueOf({ playedAt: null, arrivedAt: null })).toBe(`Ranked 2v2 · Patch ${patch}`)
  })

  test('is left out when the api doesn’t say', async () => {
    expect(await venueOf()).toBe('Ranked 2v2')
  })

  test('is exact on the visitor’s own clock', () => {
    const at = '2026-12-31T23:07:00.000Z'
    const inBerlin = { offsetMinutesAt: () => -60, isTwelveHour: false }

    expect(exactTimeOf(at, inBerlin)).toBe('1 Jan 2027, 00:07')
    expect(exactTimeOf(at, { offsetMinutesAt: () => 300, isTwelveHour: true })).toBe('31 Dec 2026, 6:07 PM')
    expect(exactTimeOf(at, { ...inBerlin, isTwelveHour: null })).toBeUndefined()
  })
})

import { describe, expect, test } from 'bun:test'
import type { InsightSummary, MatchInsights, SummaryPlayer } from '@brawltome/contracts'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { leadSamplesFor } from '../src/components/match/lead/lead-samples'
import { MatchHeader } from '../src/components/match/page/header/MatchHeader'
import { scoreOf } from '../src/components/match/page/header/score'
import { readMatchStory } from '../src/components/match/page/match-story'
import { placedSidesOf, playersInOrder } from '../src/components/match/places'
import { queueName } from '../src/components/match/queue-name'
import { routeTree } from '../src/routeTree.gen'
import { readInsights } from './match-fixtures'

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

async function headerOf(insights: MatchInsights): Promise<string> {
  const router = createRouter({ routeTree, history: createMemoryHistory() })

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <MatchHeader insights={insights} story={readMatchStory(insights)} replayFile={undefined} />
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

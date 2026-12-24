import { describe, expect, test } from 'bun:test'
import { drawnPart, linesByMode } from '../src/components/player/history/chart-lines'
import type { ChartPart } from '../src/components/player/history/chart-parts'
import { partLabel, partsOf } from '../src/components/player/history/chart-parts'
import { scaleOf, ticksOf } from '../src/components/player/history/chart-scale'
import { ratingsAlong, shapeBetween } from '../src/components/player/history/chart-shape'
import { barsOf, ratingAt, ratingsOf, shapeOf } from '../src/components/player/history/line-shape'
import { tierColour } from '../src/components/player/player-format'
import { chartPoint, ladderPoint, ladderSeason, soloQueue, teamWith } from './history-samples'

const anyWidth = 0

function summaryOf(parts: ChartPart[]) {
  return parts.map((part) => [partLabel(part), part.games, part.change])
}

describe('the days under the graph', () => {
  test('a day adds up its games, wins and rating', () => {
    const points = [
      chartPoint('2026-12-20T12:00:00.000Z', 10, 1500, 5),
      chartPoint('2026-12-20T18:00:00.000Z', 14, 1520, 8),
      chartPoint('2026-12-20T21:00:00.000Z', 20, 1510, 10),
    ]

    expect(partsOf(points, anyWidth)).toMatchObject([{ games: 10, wins: 5, change: 10, from: 0, to: 1 }])
  })

  test('the more games a day has the wider it is', () => {
    const points = [
      chartPoint('2026-12-20T12:00:00.000Z', 0),
      chartPoint('2026-12-20T18:00:00.000Z', 30),
      chartPoint('2026-12-21T18:00:00.000Z', 40),
    ]

    expect(partsOf(points, anyWidth).map(({ from, to }) => [from, to])).toEqual([
      [0, 0.75],
      [0.75, 1],
    ])
  })

  test('games first seen days later may be from any day since', () => {
    const points = [chartPoint('2026-12-16T18:00:00.000Z', 0, 1500), chartPoint('2026-12-20T18:00:00.000Z', 30, 1550)]

    expect(summaryOf(partsOf(points, anyWidth))).toEqual([['17 – 20 Dec', 30, 50]])
  })

  test('a day too short for its label joins its shorter neighbour', () => {
    const points = [
      chartPoint('2026-12-18T12:00:00.000Z', 0, 1500),
      chartPoint('2026-12-18T18:00:00.000Z', 50, 1510),
      chartPoint('2026-12-19T18:00:00.000Z', 52, 1520),
      chartPoint('2026-12-20T18:00:00.000Z', 72, 1500),
    ]

    expect(summaryOf(partsOf(points, 0.1))).toEqual([
      ['18 Dec', 50, 10],
      ['19 – 20 Dec', 22, -10],
    ])
  })

  test('a rating that changed without a game has no day', () => {
    const points = [chartPoint('2026-12-18T12:00:00.000Z', 5, 1500), chartPoint('2026-12-19T12:00:00.000Z', 5, 1490)]

    expect(partsOf(points, anyWidth)).toEqual([])
  })

  test('an older standing the ladder repeats counts once', () => {
    const points = [
      chartPoint('2026-12-20T12:00:00.000Z', 100, 1500),
      chartPoint('2026-12-20T13:00:00.000Z', 110, 1540),
      chartPoint('2026-12-20T14:00:00.000Z', 100, 1500),
      chartPoint('2026-12-20T15:00:00.000Z', 110, 1540),
    ]

    expect(partsOf(points, anyWidth)).toMatchObject([{ games: 10, change: 40 }])
  })

  test('days of two months name both', () => {
    const start = Date.parse('2026-11-28T12:00:00.000Z')
    const end = Date.parse('2026-12-02T12:00:00.000Z')

    expect(partLabel({ start, end })).toBe('28 Nov – 2 Dec')
  })
})

describe('what the bars stand on', () => {
  function pointsAt(...ratings: number[]) {
    return ratings.map((rating, index) => chartPoint(`2026-12-${10 + index}T12:00:00.000Z`, index, rating))
  }

  test('the floor of a rank the ratings come near', () => {
    expect(scaleOf(pointsAt(2050, 2300)).low).toBe(2000)
  })

  test('a round number with a tick when every floor is far below', () => {
    const scale = scaleOf(pointsAt(2435, 2551))

    expect(scale.low % 10).toBe(0)
    expect(scale.low).toBeGreaterThan(2300)
    expect(ticksOf(scale)).toContain(scale.low)
  })
})

describe('the colour of a bar', () => {
  function coloursOf(tiers: Array<[number, string]>): string[] {
    const points = tiers.map(([rating, tier], index) => ({
      ...chartPoint(`2026-12-${10 + index}T12:00:00.000Z`, index, rating),
      tier,
    }))

    return barsOf(shapeOf(points, scaleOf(points)), points.length).map(({ colour }) => colour)
  }

  const platinum = tierColour('Platinum 1')
  const gold = tierColour('Gold 1')

  test('is the one of its rank', () => {
    expect(
      coloursOf([
        [1600, 'Gold 4'],
        [1700, 'Platinum 1'],
      ]),
    ).toEqual([gold, platinum])
  })

  test('stays when the rating drops under the rank, the game keeps it for the season', () => {
    expect(
      coloursOf([
        [1700, 'Platinum 1'],
        [1640, 'Platinum 0'],
        [1600, 'Platinum 0'],
      ]),
    ).toEqual([platinum, platinum, platinum])
  })
})

describe('the shape of a line', () => {
  test('shows no rating the player didn’t have', () => {
    const ratings = ratingsAlong([
      { x: 0, rating: 1500 },
      { x: 0.1, rating: 1700 },
      { x: 0.2, rating: 1690 },
      { x: 1, rating: 1900 },
    ])

    expect(Math.min(...ratings)).toBe(1500)
    expect(Math.max(...ratings)).toBe(1900)
    expect(Math.max(...ratings.slice(0, 40))).toBeLessThanOrEqual(1700)
  })

  test('runs over the games, however long the days between them were', () => {
    const ratings = ratingsOf([
      chartPoint('2026-12-01T18:00:00.000Z', 10, 1500),
      chartPoint('2026-12-20T18:00:00.000Z', 20, 1600),
      chartPoint('2026-12-20T21:00:00.000Z', 50, 1300),
    ])

    expect(ratingAt(ratings, 0.25)).toBeCloseTo(1600, -1)
    expect(ratingAt(ratings, 1)).toBe(1300)
  })

  test('of two ratings after the same game the later one counts', () => {
    const ratings = ratingsOf([
      chartPoint('2026-12-01T00:00:00.000Z', 10, 1500),
      chartPoint('2026-12-02T00:00:00.000Z', 20, 1600),
      chartPoint('2026-12-03T00:00:00.000Z', 20, 1590),
    ])

    expect(ratings.at(-1)).toBe(1590)
  })

  test('halfway to another line, the line and its axis are halfway too', () => {
    const from = { ratings: [1000, 1200], rankFloors: [910, 1130], low: 900, high: 1300 }
    const to = { ratings: [2000, 2000], rankFloors: [2000, 2000], low: 1900, high: 2100 }

    expect(shapeBetween(from, to, 0.5)).toEqual({
      ratings: [1500, 1600],
      rankFloors: [1455, 1565],
      low: 1400,
      high: 1700,
    })
  })
})

describe('the lines of a player', () => {
  const day = '2026-12-20T18:00:00.000Z'

  test('2v2 has the best team of each season, the newest season first', () => {
    const lines = linesByMode(
      [],
      [],
      [
        ladderSeason(43, [
          teamWith(8, 'Eight', [ladderPoint(day, 40, 1500)]),
          teamWith(9, 'Nine', [ladderPoint(day, 30, 1600)]),
        ]),
        ladderSeason(44, [teamWith(8, 'Eight', [ladderPoint(day, 12, 1400)])]),
      ],
    )

    expect(lines['2v2'].map(({ title, partner }) => [title, partner?.name])).toEqual([
      ['Season 44', 'Eight'],
      ['Season 43', 'Nine'],
    ])
  })

  test('the page is sent the points of the best team, and of the others who was in them', () => {
    const best = teamWith(9, 'Nine', [ladderPoint(day, 30, 1600)])
    const other = teamWith(8, 'Eight', [ladderPoint(day, 40, 1500)])

    expect(drawnPart(ladderSeason(43, [other, best])).ladders).toEqual([{ ...other, points: [] }, best])
  })

  test('a mode without a reading has none', () => {
    const lines = linesByMode([], [], [ladderSeason(43, [soloQueue([])])])

    expect(lines).toEqual({ '1v1': [], '2v2': [], solo2v2: [] })
  })
})

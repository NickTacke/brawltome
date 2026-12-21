import { describe, expect, test } from 'bun:test'
import { busiestStretch, busyStep, hourText, stretchText, toLocalHours } from '../src/components/stats/busiest-hours'
import { gamesBars, medianGames, shareFromGames } from '../src/components/stats/games-played'
import {
  ladderBars,
  ladderTiers,
  lowestRating,
  placeText,
  playersFrom,
  ratingOfPlace,
} from '../src/components/stats/ladder'
import { likelyRegion } from '../src/components/stats/visitor-region'

const ladderSteps = 230

function ladderWith(playersByRating: Record<number, number>) {
  const players = Array.from({ length: ladderSteps }, () => 0)

  for (const [rating, count] of Object.entries(playersByRating)) {
    players[(Number(rating) - lowestRating) / 10] = count
  }

  return { players, games: players.map((count) => count * 10), wins: players.map((count) => count * 5) }
}

describe('ladder', () => {
  test.each([
    [0, 20_000, 'Above everyone'],
    [37, 20_000, 'Top 37 players'],
    [100, 200_000, 'Top 100 players'],
    [101, 200_000, 'Top 0.1%'],
    [37, 500, 'Top 7.4%'],
    [4_800, 20_000, 'Top 24%'],
    [10_000, 20_000, 'Top 50%'],
    [17_200, 20_000, 'Better than 14%'],
    [20_000, 20_000, 'Bottom 0.1%'],
  ])('%p of %p players from a rating up reads as %p', (playersFromHere, total, text) => {
    expect(placeText(playersFromHere, total, 'players')).toBe(text)
  })

  test('a rating above the last step still finds the players in it', () => {
    const ladder = ladderWith({ 1500: 95, 2490: 5 })

    expect(playersFrom(ladder, 1500)).toBe(100)
    expect(playersFrom(ladder, 2490)).toBe(5)
    expect(playersFrom(ladder, 2900)).toBe(5)
  })

  test('players below the chart count in the lowest tier but get no bar', () => {
    const ladder = ladderWith({ 400: 7, 720: 3 })

    expect(ladderBars(ladder).reduce((total, bar) => total + bar.players, 0)).toBe(3)
    expect(ladderTiers(ladder)[0]).toMatchObject({ name: 'Tin', players: 10, winRate: 0.5 })
  })

  test('a place no one holds yet has no rating', () => {
    const ladder = ladderWith({ 1500: 60, 2000: 40 })

    expect(ratingOfPlace(ladder, 40)).toBe(2000)
    expect(ratingOfPlace(ladder, 41)).toBe(1500)
    expect(ratingOfPlace(ladder, 101)).toBeNull()
  })
})

describe('busiest hours', () => {
  const quietDay = Array.from({ length: 24 }, () => 10)

  test('moves the utc hours to the visitor', () => {
    const byUtcHour = quietDay.with(23, 99)

    expect(toLocalHours(byUtcHour, 1)[0]).toBe(99)
    expect(toLocalHours(byUtcHour, -5)[18]).toBe(99)
  })

  test('finds a stretch that runs past midnight', () => {
    const hours = quietDay.with(23, 50).with(0, 60).with(1, 50)

    expect(busiestStretch(hours)).toEqual({ from: 23, to: 2 })
  })

  test('is not thrown off by one odd hour', () => {
    const hours = quietDay.with(4, 55).with(18, 50).with(19, 50).with(20, 50)

    expect(busiestStretch(hours)).toEqual({ from: 18, to: 21 })
  })
})

describe('times', () => {
  test('follow the clock the visitor reads', () => {
    expect(hourText(0, false)).toBe('00:00')
    expect(hourText(0, true)).toBe('12 AM')
    expect(hourText(12, true)).toBe('12 PM')
    expect(stretchText({ from: 17, to: 20 }, false)).toBe('17:00–20:00')
    expect(stretchText({ from: 17, to: 20 }, true)).toBe('5–8 PM')
    expect(stretchText({ from: 23, to: 2 }, true)).toBe('11 PM–2 AM')
  })

  test('shade an hour by its share of the busiest one', () => {
    expect([0, 24, 25, 50, 75, 100].map((games) => busyStep(games, 100))).toEqual([0, 0, 1, 2, 3, 3])
  })
})

describe('likely region', () => {
  test.each([
    ['Europe/Amsterdam', 'EU'],
    ['America/New_York', 'US-E'],
    ['America/Los_Angeles', 'US-W'],
    ['America/Argentina/Buenos_Aires', 'BRZ'],
    ['Asia/Riyadh', 'ME'],
    ['Asia/Tokyo', 'JPN'],
    ['Asia/Singapore', 'SEA'],
    ['Africa/Johannesburg', 'SA'],
    ['Pacific/Auckland', 'AUS'],
    ['UTC', 'EU'],
  ] as const)('%s plays on %s', (timeZone, region) => {
    expect(likelyRegion(timeZone)).toBe(region)
  })
})

describe('games played', () => {
  const playersByGames = Array.from({ length: 302 }, () => 0)
    .with(10, 50)
    .with(14, 10)
    .with(15, 30)
    .with(301, 10)

  test('groups players and keeps the busiest ones in the last bar', () => {
    const bars = gamesBars(playersByGames)

    expect(bars[0]).toEqual({ from: 10, players: 60 })
    expect(bars[1]).toEqual({ from: 15, players: 30 })
    expect(bars.at(-1)).toEqual({ from: 100, players: 10 })
  })

  test('finds the middle player and the share from a number of games up', () => {
    expect(medianGames(playersByGames)).toBe(10)
    expect(shareFromGames(playersByGames, 15)).toBeCloseTo(0.4)
  })
})

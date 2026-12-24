import { describe, expect, test } from 'bun:test'
import {
  busiestStretch,
  busyStep,
  hourText,
  localHour,
  offsetHoursOf,
  stretchText,
  toLocalHours,
} from '../src/components/stats/busiest-hours'
import {
  ladderBars,
  ladderOf,
  ladderTiers,
  placeText,
  playersFrom,
  ratingOfPlace,
  regionLadderOf,
  typedRating,
} from '../src/components/stats/ladder'
import { likelyRegion } from '../src/components/stats/visitor-region'
import { laddersOf, ladderWith, regionLadder, stepsWith } from './stats-fixtures'

describe('ladder', () => {
  test.each([
    [0, 20_000, 'Above everyone'],
    [1, 20_000, 'Top 1'],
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

  test.each([
    ['', '', null],
    ['1', '1', null],
    ['17', '17', null],
    ['199', '199', null],
    ['200', '200', 200],
    ['1 7o00', '1700', 1700],
    ['9999', '3000', 3000],
  ])('typing %p shows %p and picks %p', (value, draft, rating) => {
    expect(typedRating(value)).toEqual({ draft, rating })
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

  test('gives each tier the win rate of its own steps', () => {
    const wins: Record<number, number> = { 1670: 1, 1680: 6, 1990: 8, 2490: 9 }

    const steps = stepsWith({ 1670: 1, 1680: 1, 1990: 1, 2490: 1 }).map((step) => ({
      ...step,
      wins: wins[step.rating] ?? 0,
    }))

    const tiers = ladderTiers(regionLadderOf({ mode: '1v1', region: 'EU' }, steps))

    expect(tiers.map(({ name, from, players: count, winRate }) => [name, from, count, winRate])).toEqual([
      ['Tin', 200, 0, 0],
      ['Bronze', 910, 0, 0],
      ['Silver', 1130, 0, 0],
      ['Gold', 1390, 1, 0.1],
      ['Platinum', 1680, 2, 0.7],
      ['Diamond', 2000, 1, 0.9],
    ])
  })

  test('the lowest and highest steps hold everyone past them', () => {
    expect(ladderWith({ 150: 2, 200: 1, 2490: 3, 2800: 4 })).toEqual(ladderWith({ 200: 3, 2490: 7 }))
  })

  test('adds up the regions of one mode', () => {
    const ladders = laddersOf([
      regionLadder('1v1', 'EU', { 1500: 4 }),
      regionLadder('1v1', 'BRZ', { 1500: 6 }),
      regionLadder('2v2', 'EU', { 1500: 9 }),
    ])

    expect(ladderOf(ladders, '1v1', 'all')).toEqual(ladderWith({ 1500: 10 }))
    expect(ladderOf(ladders, '1v1', 'BRZ')).toEqual(ladderWith({ 1500: 6 }))
    expect(ladderOf(ladders, 'solo2v2', 'all').players).toEqual([])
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

  test.each([
    ['Amsterdam', -60, 1, 0],
    ['New York', 300, -5, 18],
    // twenty to five in the morning, in the hour that began at half past four
    ['Kolkata', -330, 6, 5],
    ['St John’s', 210, -3, 20],
  ])('finds the hour of 23:10 utc in %s', (_, minutesBehindUtc, offsetHours, hour) => {
    expect(offsetHoursOf(minutesBehindUtc)).toBe(offsetHours)
    expect(localHour(23, offsetHours)).toBe(hour)
    // and the games of that utc hour sit in the same cell
    expect(toLocalHours(quietDay.with(23, 99), offsetHours)[hour]).toBe(99)
  })

  test('finds a stretch that runs past midnight', () => {
    const hours = quietDay.with(23, 50).with(0, 60).with(1, 50)

    expect(busiestStretch(hours)).toEqual({ from: 23, to: 2 })
  })

  test('skips a stretch with an unknown hour in it', () => {
    const hours = quietDay.with(4, 99).with(5, 99).with(18, 50)

    expect(busiestStretch([...hours.slice(0, 4), null, ...hours.slice(5)])).toEqual({ from: 5, to: 8 })
    expect(busiestStretch(quietDay.map(() => null))).toBeNull()
    expect(toLocalHours([null, ...quietDay.slice(1)], 1)[1]).toBeNull()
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
    ['America/Argentina/Cordoba', 'BRZ'],
    ['Asia/Yekaterinburg', 'EU'],
    ['Asia/Jerusalem', 'ME'],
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

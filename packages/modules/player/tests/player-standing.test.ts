import { describe, expect, test } from 'bun:test'
import type { SeenStanding } from '../domain/player-standing'
import { newestStanding, ofNewestSeason } from '../domain/player-standing'

const seasonStart = new Date('2026-09-23T16:00:00.000Z')
const seasonOf = (seenAt: Date) => (seenAt >= seasonStart ? 41 : 40)

const lastSeason = new Date('2026-09-20T12:00:00.000Z')
const noon = new Date('2026-10-05T12:00:00.000Z')
const tenMinutesLater = new Date('2026-10-05T12:10:00.000Z')
const nextDay = new Date('2026-10-06T12:00:00.000Z')

function seen(seenAt: Date, changes: Partial<SeenStanding> = {}): SeenStanding {
  return { region: 'EU', rating: 2100, peakRating: 2150, tier: 'Diamond', wins: 30, games: 50, seenAt, ...changes }
}

describe('newestStanding', () => {
  test('is null when neither source has numbers', () => {
    expect(newestStanding(null, null, seasonOf)).toBeNull()
  })

  test.each([{ rating: 0 }, { games: 0, wins: 0 }])('a refresh with %p is no standing', (zeros) => {
    expect(newestStanding(null, seen(noon, zeros), seasonOf)).toBeNull()

    expect(newestStanding(seen(lastSeason), seen(noon, zeros), seasonOf)).toEqual({ ...seen(lastSeason), season: 40 })
  })

  test('takes the ladder when it saw them after the refresh', () => {
    const ladder = seen(nextDay, { rating: 2200, games: 60, region: 'US-E' })

    expect(newestStanding(ladder, seen(noon), seasonOf)).toEqual({ ...ladder, season: 41 })
  })

  test('takes a refresh newer than the ladder', () => {
    const refresh = seen(nextDay, { rating: 2200, games: 60, region: 'US-E' })

    expect(newestStanding(seen(noon), refresh, seasonOf)).toEqual({ ...refresh, season: 41 })
  })

  test('keeps the ladder over a refresh that repeats an older answer', () => {
    const ladder = seen(noon, { rating: 2200, games: 60 })

    expect(newestStanding(ladder, seen(tenMinutesLater), seasonOf)).toEqual({ ...ladder, season: 41 })
  })

  test('was seen when the ladder first showed the games of a newer refresh', () => {
    expect(newestStanding(seen(noon), seen(nextDay), seasonOf)?.seenAt).toEqual(noon)
    expect(newestStanding(seen(noon), seen(nextDay, { games: 51 }), seasonOf)?.seenAt).toEqual(nextDay)
  })

  test("last season's games say nothing about when this season's were seen", () => {
    expect(newestStanding(seen(lastSeason), seen(noon), seasonOf)).toEqual({ ...seen(noon), season: 41 })
  })

  test('stays Valhallan after a refresh that says Diamond, within the season', () => {
    const valhallan = { tier: 'Valhallan' }

    const tierAfter = (ladderSeenAt: Date, tier: string) =>
      newestStanding(seen(ladderSeenAt, valhallan), seen(nextDay, { tier, games: 55 }), seasonOf)?.tier

    expect(tierAfter(noon, 'Diamond')).toBe('Valhallan')
    expect(tierAfter(noon, 'Platinum 5')).toBe('Platinum 5')
    expect(tierAfter(lastSeason, 'Diamond')).toBe('Diamond')
  })
})

describe('ofNewestSeason', () => {
  test('leaves out older seasons and puts the best rating first', () => {
    const standing = (rating: number, season: number) => ({ ...seen(noon, { rating }), season })

    expect(ofNewestSeason([standing(1500, 41), standing(2400, 40), standing(1900, 41)])).toEqual([
      standing(1900, 41),
      standing(1500, 41),
    ])
  })

  test('is empty without standings', () => {
    expect(ofNewestSeason([])).toEqual([])
  })
})

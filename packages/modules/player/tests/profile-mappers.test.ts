import { describe, expect, test } from 'bun:test'
import { mapPlayerCareerProfile } from '../api/map-career-profile'
import { mapPlayerRankedProfile } from '../api/map-ranked-profile'
import type { CareerPlayerProfile } from '../domain/career-profile'
import type { RankedPlayerProfile } from '../domain/ranked-profile'

const observedAt = new Date('2026-08-09T22:00:00Z')

function rankedProfile(snapshot: Partial<NonNullable<RankedPlayerProfile['snapshot']>> = {}): RankedPlayerProfile {
  return {
    brawlhallaId: 42,
    checkedAt: observedAt,
    lastSuccessAt: observedAt,
    freshness: 'fresh',
    freshForSeconds: 3600,
    snapshot: {
      oneVsOne: {
        rating: 0,
        peakRating: 782,
        tier: 'Tin 0',
        wins: 0,
        games: 0,
        region: 'US-E',
        globalRank: null,
        regionRank: null,
      },
      rankedLegends: [],
      mainLegend: null,
      fixedTeams: [],
      soloQueue: [],
      ratingHistory: [],
      observedRatingDirection: null,
      ...snapshot,
    },
  }
}

describe('mapPlayerRankedProfile', () => {
  test('writes every date as an ISO string', () => {
    const earlier = new Date('2026-08-09T21:55:00Z')

    const profile = rankedProfile({
      ratingHistory: [
        {
          source: 'v0-player-snapshot',
          rating: 0,
          peakRating: 782,
          tier: 'Tin 0',
          wins: 0,
          games: 0,
          recordedAt: observedAt,
        },
        { source: 'legacy-v2', rating: 100, peakRating: 782, tier: 'Tin 0', wins: 1, games: 0, recordedAt: earlier },
      ],
      observedRatingDirection: {
        direction: 'down',
        ratingChange: -100,
        observationCount: 2,
        fromObservedAt: earlier,
        toObservedAt: observedAt,
      },
    })

    expect(mapPlayerRankedProfile(profile)).toMatchObject({
      checkedAt: '2026-08-09T22:00:00.000Z',
      lastSuccessAt: '2026-08-09T22:00:00.000Z',
      snapshot: {
        ratingHistory: [{ recordedAt: '2026-08-09T22:00:00.000Z' }, { recordedAt: '2026-08-09T21:55:00.000Z' }],
        observedRatingDirection: {
          direction: 'down',
          ratingChange: -100,
          fromObservedAt: '2026-08-09T21:55:00.000Z',
          toObservedAt: '2026-08-09T22:00:00.000Z',
        },
      },
    })
  })

  test('answers sparsePulse as null, with and without a snapshot', () => {
    const neverFetched = { ...rankedProfile(), lastSuccessAt: null, freshness: 'unavailable' as const, snapshot: null }

    expect(mapPlayerRankedProfile(rankedProfile())).toHaveProperty('sparsePulse', null)
    expect(mapPlayerRankedProfile(neverFetched)).toHaveProperty('sparsePulse', null)
  })

  test('answers an unplaced 1v1 region with null instead of failing the profile', () => {
    const unplaced = rankedProfile({
      oneVsOne: {
        rating: 0,
        peakRating: 0,
        tier: 'none',
        wins: 0,
        games: 0,
        region: '',
        globalRank: null,
        regionRank: null,
      },
    })

    expect(mapPlayerRankedProfile(unplaced)).toMatchObject({ snapshot: { oneVsOne: { region: null } } })
  })

  test('refuses a profile the contract does not allow', () => {
    const unavailableWithAge = {
      ...rankedProfile(),
      lastSuccessAt: null,
      freshness: 'unavailable',
      freshForSeconds: 42,
      snapshot: null,
    }

    expect(() => mapPlayerRankedProfile(unavailableWithAge as RankedPlayerProfile)).toThrow()
  })

  test('answers no profile with null', () => {
    expect(mapPlayerRankedProfile(null)).toBeNull()
  })
})

describe('mapPlayerCareerProfile', () => {
  const careerProfile: CareerPlayerProfile = {
    brawlhallaId: 42,
    checkedAt: observedAt,
    lastSuccessAt: observedAt,
    snapshotSource: 'v0-player-snapshot',
    freshness: 'fresh',
    freshForSeconds: 43_200,
    snapshot: {
      guild: { guildId: 2_616_365, guildName: 'Son of God' },
      account: { xp: 0, level: 0, xpPercentage: 0 },
      combat: {
        games: 0,
        wins: 0,
        matchTime: 0,
        damageBomb: '9007199254740993',
        damageMine: '0',
        damageSpikeball: '0',
        damageSidekick: '0',
        snowballHits: 0,
        bombKos: 0,
        mineKos: 0,
        spikeballKos: 0,
        sidekickKos: 0,
        snowballKos: 0,
      },
      legends: [],
      weapons: [],
    },
  }

  test('writes dates as ISO strings and keeps damage past the safe integer range exact', () => {
    expect(mapPlayerCareerProfile(careerProfile)).toMatchObject({
      checkedAt: '2026-08-09T22:00:00.000Z',
      lastSuccessAt: '2026-08-09T22:00:00.000Z',
      freshForSeconds: 43_200,
      snapshot: {
        guild: { guildId: 2_616_365, guildName: 'Son of God' },
        combat: { games: 0, damageBomb: '9007199254740993' },
      },
    })
  })

  test('refuses a profile the contract does not allow', () => {
    const unavailableWithAge = {
      ...careerProfile,
      lastSuccessAt: null,
      snapshotSource: null,
      freshness: 'unavailable',
      freshForSeconds: 3600,
      snapshot: null,
    }

    expect(() => mapPlayerCareerProfile(unavailableWithAge as CareerPlayerProfile)).toThrow()
  })
})

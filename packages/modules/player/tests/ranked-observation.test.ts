import { describe, expect, test } from 'bun:test'
import { withNewerObservation, withNewerOneVsOneObservation } from '../domain/ranked-observation'

const refreshedAt = new Date('2026-08-09T22:00:00.000Z')
const justBefore = new Date('2026-08-09T21:59:59.999Z')
const halfAnHourBefore = new Date('2026-08-09T21:30:00.000Z')
const longBefore = new Date('2026-08-09T21:29:59.999Z')
const justAfter = new Date('2026-08-09T22:00:00.001Z')

const stored = { rating: 1_600, peakRating: 1_700, tier: 'Gold 3', wins: 60, games: 100 }

const observed = {
  rating: 1_720,
  peakRating: 1_730,
  tier: 'Platinum 1',
  wins: 70,
  games: 115,
  observedAt: justAfter,
}

const requiredNumbers = ['rating', 'peakRating', 'wins', 'games'] as const

describe('solo queue and fixed team values', () => {
  test('come from an observation newer than the refresh', () => {
    expect(withNewerObservation(stored, observed, refreshedAt)).toEqual({
      rating: 1_720,
      peakRating: 1_730,
      tier: 'Platinum 1',
      wins: 70,
      games: 115,
    })
  })

  test('stay stored when the observation is older than the refresh or from the same moment', () => {
    const sameGames = { ...observed, games: stored.games }

    expect(withNewerObservation(stored, { ...sameGames, observedAt: justBefore }, refreshedAt)).toEqual(stored)
    expect(withNewerObservation(stored, { ...sameGames, observedAt: refreshedAt }, refreshedAt)).toEqual(stored)
  })

  test('come from an observation shortly before the refresh when that repeated an answer with fewer games', () => {
    const { observedAt: _observedAt, ...values } = observed

    for (const observedAt of [halfAnHourBefore, justBefore, refreshedAt]) {
      expect(withNewerObservation(stored, { ...observed, observedAt }, refreshedAt)).toEqual(values)
    }
  })

  test('stay stored when an observation long before the refresh has more games, as after a season reset', () => {
    expect(withNewerObservation(stored, { ...observed, observedAt: longBefore }, refreshedAt)).toEqual(stored)
  })

  test('stay stored when there is no observation', () => {
    const nothingObserved = {
      rating: null,
      peakRating: null,
      tier: null,
      wins: null,
      games: null,
      observedAt: null,
    }

    expect(withNewerObservation(stored, nothingObserved, refreshedAt)).toEqual(stored)
    expect(withNewerObservation(stored, { ...observed, observedAt: null }, refreshedAt)).toEqual(stored)
  })

  test.each(requiredNumbers)('stay stored when the observation has no %s', (missing) => {
    expect(withNewerObservation(stored, { ...observed, [missing]: null }, refreshedAt)).toEqual(stored)
  })

  test('take zeros as numbers', () => {
    const zeros = { rating: 0, peakRating: 0, tier: 'Tin 0', wins: 0, games: 0 }

    expect(withNewerObservation(stored, { ...zeros, observedAt: justAfter }, refreshedAt)).toEqual(zeros)
  })

  test('keep the stored tier when the observation has none', () => {
    expect(withNewerObservation(stored, { ...observed, tier: null }, refreshedAt)).toEqual({
      rating: 1_720,
      peakRating: 1_730,
      tier: 'Gold 3',
      wins: 70,
      games: 115,
    })
  })

  test('leave the region out of the result', () => {
    const observedElsewhere = { ...observed, region: 'US-E' }

    expect(withNewerObservation(stored, observedElsewhere, refreshedAt)).not.toHaveProperty('region')
  })
})

describe('1v1 values', () => {
  const storedInEurope = { ...stored, region: 'EU' }
  const observedInAmerica = { ...observed, region: 'US-E' }

  test('come from a newer observation together with its region', () => {
    expect(withNewerOneVsOneObservation(storedInEurope, observedInAmerica, refreshedAt)).toEqual({
      rating: 1_720,
      peakRating: 1_730,
      tier: 'Platinum 1',
      wins: 70,
      games: 115,
      region: 'US-E',
    })
  })

  test.each([longBefore, null])('stay stored when observed at %p', (observedAt) => {
    expect(withNewerOneVsOneObservation(storedInEurope, { ...observedInAmerica, observedAt }, refreshedAt)).toEqual(
      storedInEurope,
    )
  })

  test.each(requiredNumbers)('stay stored when the observation has no %s', (missing) => {
    expect(
      withNewerOneVsOneObservation(storedInEurope, { ...observedInAmerica, [missing]: null }, refreshedAt),
    ).toEqual(storedInEurope)
  })

  test.each([null, ''])('stay stored when the observation has region %p', (region) => {
    expect(withNewerOneVsOneObservation(storedInEurope, { ...observedInAmerica, region }, refreshedAt)).toEqual(
      storedInEurope,
    )
  })

  test('keep the stored tier when the observation has none', () => {
    expect(withNewerOneVsOneObservation(storedInEurope, { ...observedInAmerica, tier: null }, refreshedAt)).toEqual({
      rating: 1_720,
      peakRating: 1_730,
      tier: 'Gold 3',
      wins: 70,
      games: 115,
      region: 'US-E',
    })
  })
})

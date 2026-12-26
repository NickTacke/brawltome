import { describe, expect, it } from 'bun:test'
import { resolveTier } from '../domain/resolve-tier'

describe('resolveTier', () => {
  it('returns api tier verbatim when present', () => {
    expect(resolveTier({ apiTier: 'Diamond', bestRating: 1500 })).toBe('Diamond')
    expect(resolveTier({ apiTier: 'Valhallan', bestRating: 2400 })).toBe('Valhallan')
    expect(resolveTier({ apiTier: 'Tin 1', bestRating: 100 })).toBe('Tin 1')
  })

  it('returns Diamond when api tier missing AND best_rating >= 2000 ("ex-Valhallan")', () => {
    expect(resolveTier({ apiTier: null, bestRating: 2000 })).toBe('Diamond')
    expect(resolveTier({ apiTier: null, bestRating: 2400 })).toBe('Diamond')
  })

  it('returns rating-bucket when api tier missing AND best_rating < 2000 (defensive, unobserved)', () => {
    const cases: Array<[number, string]> = [
      [1999, 'Platinum'],
      [1700, 'Platinum'],
      [1699, 'Gold'],
      [1400, 'Gold'],
      [1399, 'Silver'],
      [1200, 'Silver'],
      [1199, 'Bronze'],
      [1000, 'Bronze'],
      [999, 'Tin'],
      [0, 'Tin'],
    ]

    for (const [bestRating, expectedTier] of cases) {
      expect(resolveTier({ apiTier: null, bestRating })).toBe(expectedTier)
    }
  })
})

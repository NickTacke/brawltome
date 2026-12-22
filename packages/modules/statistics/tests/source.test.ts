import { describe, expect, test } from 'bun:test'
import { decodeRankedEvidence } from '../source'

const playerId = 91913839

const ranked = {
  brawlhalla_id: playerId,
  name: 'Observed',
  games: 20,
  wins: 12,
  rating: 2100,
  peak_rating: 2200,
  tier: 'Diamond',
  region: 'EU',
  region_ranks: [],
  legends: [{ legend_id: 3, games: 10, wins: 6, rating: 2050, peak_rating: 2150, tier: 'Diamond' }],
}

describe('ranked evidence from V1', () => {
  test('accepts ranked_1v1 evidence for the requested player', () => {
    expect(decodeRankedEvidence(ranked, playerId)).toEqual({
      brawlhallaId: playerId,
      games: 20,
      wins: 12,
      rating: 2100,
      peakRating: 2200,
      tier: 'Diamond',
      region: 'EU',
      legends: [{ legendId: 3, games: 10, wins: 6, rating: 2050, peakRating: 2150, tier: 'Diamond' }],
    })
  })

  test('preserves an omitted top-level ranked tier as unknown', () => {
    const { tier: _omitted, ...withoutTier } = ranked

    expect(decodeRankedEvidence(withoutTier, playerId)).toMatchObject({
      brawlhallaId: playerId,
      tier: null,
      legends: [{ tier: 'Diamond' }],
    })

    expect(() => decodeRankedEvidence({ ...withoutTier, tier: 1 }, playerId)).toThrow('tier')
  })

  test('treats a missing or blank legend tier as unknown', () => {
    const [legend] = ranked.legends
    const { tier: _omitted, ...legendWithoutTier } = legend

    for (const sourceLegend of [legendWithoutTier, { ...legend, tier: null }, { ...legend, tier: '' }]) {
      const decoded = decodeRankedEvidence({ ...ranked, legends: [sourceLegend] }, playerId)

      expect(decoded.legends[0]?.tier).toBeNull()
    }
  })

  test('still rejects a legend tier of the wrong type', () => {
    const [legend] = ranked.legends

    expect(() => decodeRankedEvidence({ ...ranked, legends: [{ ...legend, tier: 7 }] }, playerId)).toThrow('tier')
  })

  test.each([
    [ranked, playerId + 1],
    [{ ...ranked, legends: [{ ...ranked.legends[0], wins: 11 }] }, playerId],
    [{ ...ranked, rating: Number.NaN }, playerId],
    [{ ...ranked, teams: [] }, playerId],
  ])('rejects wrong-player, contradictory, malformed, or team-bearing ranked evidence %#', (payload, requestedId) => {
    expect(() => decodeRankedEvidence(payload, requestedId)).toThrow()
  })
})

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
  test('reads the rating and legends of the requested player', () => {
    expect(decodeRankedEvidence(ranked, playerId)).toEqual({
      rating: 2100,
      legends: [{ legendId: 3, games: 10, wins: 6, rating: 2050, peakRating: 2150 }],
    })
  })

  test('reads a player whose region is blank and whose tiers are missing or blank', () => {
    const { tier: _playerTier, ...playerWithoutTier } = ranked
    const [legend] = ranked.legends
    const { tier: _legendTier, ...legendWithoutTier } = legend

    for (const sourceLegend of [legendWithoutTier, { ...legend, tier: null }, { ...legend, tier: '' }]) {
      const payload = { ...playerWithoutTier, region: '', legends: [sourceLegend] }

      expect(decodeRankedEvidence(payload, playerId)).toEqual({
        rating: 2100,
        legends: [{ legendId: 3, games: 10, wins: 6, rating: 2050, peakRating: 2150 }],
      })
    }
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

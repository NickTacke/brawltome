import { describe, expect, test } from 'bun:test'
import { decodeLeaderboardPage, normalizeRegion } from '../domain/decode-leaderboard-page'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import { LeaderboardSourceError } from '../domain/leaderboard-source'
import { metrics, player, realShapedRows } from './leaderboard-page-fixtures'

function decode(mode: LeaderboardMode, row: unknown = realShapedRows[mode]) {
  return decodeLeaderboardPage({ rankings: [row], total_pages: 4, additive: true }, { mode, region: 'EU', page: 1 })
}

describe('normalizeRegion', () => {
  test('maps JPS -> JPN (the only divergent region)', () => {
    expect(normalizeRegion('JPS')).toBe('JPN')
  })

  test('passes through canonical region codes unchanged', () => {
    for (const r of ['US-E', 'US-W', 'EU', 'SEA', 'BRZ', 'AUS', 'JPN', 'ME', 'SA']) {
      expect(normalizeRegion(r)).toBe(r)
    }
  })

  test('passes through unknown codes unchanged', () => {
    expect(normalizeRegion('XYZ')).toBe('XYZ')
  })
})

describe('V1 ranked leaderboard page', () => {
  test('decodes every live-shaped mode into an explicit non-interchangeable identity', () => {
    expect(decode('1v1').rankings[0].identity).toEqual({
      type: 'one-vs-one-player',
      player: player(42, 'Ada'),
    })

    expect(decode('2v2').rankings[0].identity).toEqual({
      type: 'fixed-two-vs-two-team',
      players: [player(3, 'Bodvar'), player(9, 'Nix')],
    })

    expect(decode('solo2v2').rankings[0].identity).toEqual({
      type: 'solo-two-vs-two-player',
      player: player(43, 'Solo Ada'),
    })

    expect(decode('3v3').rankings[0].identity).toEqual({
      type: 'three-vs-three-player',
      player: player(44, 'Three Ada'),
    })
  })

  test('accepts additive fields, preserves supported row regions, and normalizes the provider JPS alias', () => {
    const row = { ...(realShapedRows['1v1'] as object), region: 'US-E', additive: true }

    expect(decode('1v1', row).rankings[0]).toMatchObject({ region: 'US-E', rating: 2100 })
    expect(decode('1v1', { ...row, region: 'JPS' }).rankings[0]).toMatchObject({ region: 'JPN' })
  })

  test('preserves official same-account couch teams as distinct participant slots', () => {
    const row = {
      ...(realShapedRows['2v2'] as object),
      players: [player(91_850_384, 'Dounia-la_put921•2'), player(91_850_384, 'Dounia-la_put921')],
    }

    expect(decode('2v2', row).rankings[0].identity).toEqual({
      type: 'fixed-two-vs-two-team',
      players: [player(91_850_384, 'Dounia-la_put921'), player(91_850_384, 'Dounia-la_put921•2')],
    })
  })

  test('uses a deterministic identity label only when a present source username is blank', () => {
    const row = {
      ...(realShapedRows['2v2'] as object),
      players: [player(9, 'Nix'), player(3, '  ')],
    }

    expect(decode('2v2', row).rankings[0].identity).toEqual({
      type: 'fixed-two-vs-two-team',
      players: [player(3, 'Name unavailable #3'), player(9, 'Nix')],
    })

    expect(() => decode('2v2', { ...row, players: [player(9, 'Nix'), { id: 3 }] })).toThrow(LeaderboardSourceError)
  })

  test('rejects zero, duplicate, missing, or cardinality-drifted contestants for every mode', () => {
    for (const mode of ['1v1', 'solo2v2', '3v3'] as const) {
      for (const players of [[], [player(0, 'Sentinel')], [player(1, 'A'), player(2, 'B')]]) {
        expect(() => decode(mode, { ...metrics, players })).toThrow(
          expect.objectContaining({ code: 'source_contract_invalid', retryable: false }),
        )
      }
    }

    for (const players of [
      [],
      [player(1, 'A')],
      [player(0, 'Sentinel'), player(2, 'B')],
      [player(1, 'A'), player(2, 'B'), player(3, 'C')],
    ]) {
      expect(() => decode('2v2', { ...metrics, players })).toThrow(
        expect.objectContaining({ code: 'source_contract_invalid', retryable: false }),
      )
    }

    expect(() => decode('2v2', { ...metrics, players: [player(1, 'A'), player(1, 'A')] })).toThrow(
      expect.objectContaining({ code: 'source_data_inconsistent', retryable: true }),
    )
  })

  test('rejects malformed or drifted required semantics', () => {
    const valid = realShapedRows['1v1'] as Record<string, unknown>

    for (const body of [
      null,
      [],
      { rankings: [realShapedRows['1v1']], total_pages: 0 },
      { rankings: [{ ...valid, players: [{ id: 42 }] }], total_pages: 1 },
      { rankings: [{ ...valid, players: undefined, id: 42, username: 'Ada' }], total_pages: 1 },
      { rankings: [{ ...valid, rating: Number.NaN }], total_pages: 1 },
      { rankings: [{ ...valid, rank: 1.5 }], total_pages: 1 },
      { rankings: [{ ...valid, wins: -1 }], total_pages: 1 },
      { rankings: [{ ...valid, wins: 2_147_483_647, losses: 1 }], total_pages: 1 },
      { rankings: [{ ...valid, region: 'OTHER' }], total_pages: 1 },
      { rankings: [{ ...valid, tier: '' }], total_pages: 1 },
    ]) {
      expect(() => decodeLeaderboardPage(body, { mode: '1v1', region: 'EU', page: 1 })).toThrow(LeaderboardSourceError)
    }
  })

  test('raises a season peak reported below the current rating instead of rejecting the page', () => {
    const row = { ...(realShapedRows['1v1'] as Record<string, unknown>), rating: 2100, best_rating: 2099 }

    expect(decode('1v1', row).rankings[0]).toMatchObject({ rating: 2100, best_rating: 2100 })
  })

  test('decodes an empty region as zero total pages', () => {
    expect(decodeLeaderboardPage({ rankings: [], total_pages: 0 }, { mode: '3v3', region: 'JPN', page: 1 })).toEqual({
      rankings: [],
      totalPages: 0,
    })

    for (const [body, page] of [
      [{ rankings: [], total_pages: 0 }, 2],
      [{ rankings: [], total_pages: 2 }, 3],
      [{ rankings: [], total_pages: -1 }, 1],
    ] as const) {
      expect(() => decodeLeaderboardPage(body, { mode: '3v3', region: 'JPN', page })).toThrow(LeaderboardSourceError)
    }
  })
})

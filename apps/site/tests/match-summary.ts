import type { MatchSummaryContract } from '@brawltome/contracts'

type SummaryPlayer = MatchSummaryContract['players'][number]

// a player of a three stock match, who won it unless told otherwise
export function matchPlayer(brawlhallaId: number, overrides: Partial<SummaryPlayer> = {}): SummaryPlayer {
  const isWinner = overrides.isWinner ?? true

  return {
    slot: 1,
    brawlhallaId,
    name: `Player ${brawlhallaId}`,
    team: 0,
    legendId: 3,
    legendName: 'Ember',
    legendKey: 'ember',
    kos: 0,
    deaths: isWinner ? 1 : 3,
    damageDealt: 100,
    score: null,
    isWinner,
    ...overrides,
  }
}

// a ranked match of a minute and a half
export function matchSummary(
  id: string,
  players: SummaryPlayer[],
  overrides: Partial<MatchSummaryContract> = {},
): MatchSummaryContract {
  return {
    id,
    patch: '11.02',
    mapName: 'Mishima Dojo',
    modeName: 'Stock',
    isRanked: true,
    isCustom: false,
    queue: 'ranked',
    hasTeams: false,
    stocks: 3,
    durationMs: 90_000,
    parsedAt: '2026-12-22T12:00:00.000Z',
    mapPictureUrl: null,
    players,
    ...overrides,
  }
}

import type { PlayerContract } from '@brawltome/contracts'

type OneVsOne = NonNullable<PlayerContract['ranked']['oneVsOne']>

export const oneVsOneStanding: OneVsOne = {
  season: 43,
  region: 'EU',
  rating: 2000,
  peakRating: 2050,
  tier: 'Diamond',
  wins: 1,
  games: 2,
  seenAt: '2026-11-01T12:00:00.000Z',
  rank: null,
}

// a player as the public players endpoints answer one
export function publicPlayer(brawlhallaId: number, changes: Partial<PlayerContract> = {}): PlayerContract {
  return {
    brawlhallaId,
    name: `Player${brawlhallaId}`,
    otherNames: [],
    mainLegend: { id: 3, name: 'Bödvar' },
    ranked: { oneVsOne: oneVsOneStanding, twoVsTwo: [], soloTwoVsTwo: null },
    ...changes,
  }
}

export function rankedWith(oneVsOne: Partial<OneVsOne> | null): PlayerContract['ranked'] {
  return { oneVsOne: oneVsOne && { ...oneVsOneStanding, ...oneVsOne }, twoVsTwo: [], soloTwoVsTwo: null }
}

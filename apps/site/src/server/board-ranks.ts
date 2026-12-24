import type { PlayerContract, PlayerRankedProfileContract } from '@brawltome/contracts'

type Rank = NonNullable<PlayerContract['ranked']['oneVsOne']>['rank']

// the game's API gives a player no ranks, so these are their places on our own 1v1 boards
export function withBoardRanks(
  profile: PlayerRankedProfileContract | null,
  rank: Rank,
): PlayerRankedProfileContract | null {
  if (!profile?.snapshot) {
    return profile
  }

  const oneVsOne = { ...profile.snapshot.oneVsOne, globalRank: rank?.global ?? null, regionRank: rank?.region ?? null }

  return { ...profile, snapshot: { ...profile.snapshot, oneVsOne } }
}

import type { LeaderboardIdentity } from '@brawltome/contracts'

export type EntryPlayer = {
  brawlhallaId: number
  name: string
  bestLegendNameKey?: string | null
  guild?: { id: number; name: string } | null
}

export function entryPlayers(entry: { identity: LeaderboardIdentity }): EntryPlayer[] {
  const { identity } = entry

  if (identity.type === 'fixed-two-vs-two-team') {
    return [...identity.players]
  }

  return [identity.player]
}

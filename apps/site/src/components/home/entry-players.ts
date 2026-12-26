import type { LeaderboardIdentity } from '@brawltome/contracts'

export type EntryPlayer = {
  brawlhallaId: number
  name: string
  bestLegendNameKey?: string | null
  // worn last on that legend
  lastSkinId: number | null
  guild?: { id: number; name: string } | null
}

// a row with the skin each of its players wore last on their best legend, in the order of its players
export type Dressed<Entry> = Entry & { lastSkinIds?: Array<number | null> }

export function entryPlayers({ identity, lastSkinIds }: Dressed<{ identity: LeaderboardIdentity }>): EntryPlayer[] {
  const players = identity.type === 'fixed-two-vs-two-team' ? identity.players : [identity.player]

  return players.map((player, index) => ({ ...player, lastSkinId: lastSkinIds?.[index] ?? null }))
}

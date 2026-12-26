import type { PublishedLeaderboardIdentity } from '../domain/leaderboard-publication'

export type StoredIdentityRow = {
  identity_kind: PublishedLeaderboardIdentity['type']
  player_one_id: number
  player_one_name: string
  player_two_id: number | null
  player_two_name: string | null
}

export function publishedIdentity(row: StoredIdentityRow): PublishedLeaderboardIdentity {
  const first = { brawlhallaId: row.player_one_id, name: row.player_one_name }

  if (row.identity_kind === 'fixed-two-vs-two-team') {
    if (row.player_two_id === null || row.player_two_name === null) {
      throw new Error('stored fixed team is incomplete')
    }

    return {
      type: row.identity_kind,
      players: [first, { brawlhallaId: row.player_two_id, name: row.player_two_name }],
    }
  }

  return { type: row.identity_kind, player: first }
}

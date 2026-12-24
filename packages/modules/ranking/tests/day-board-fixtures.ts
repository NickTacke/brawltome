import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import type { LeaderboardScope } from '../domain/leaderboard-publication'

type Mode = '1v1' | '2v2' | 'solo2v2'
export type Listed = {
  id: number
  teammateId?: number
  rating: number
  wins: number
  losses?: number
  tier?: string
}

export type Board = {
  scope: LeaderboardScope
  windowAt: Date
  listed: Listed[]
  mode?: Mode
  // false for a board that is still being written
  isFinalized?: boolean
}

export const hourMs = 60 * 60 * 1000

const identityKinds: Record<Mode, string> = {
  '1v1': 'one-vs-one-player',
  '2v2': 'fixed-two-vs-two-team',
  solo2v2: 'solo-two-vs-two-player',
}

// one page deep, and listed in the order given
export async function publishBoard(database: TestDatabase, board: Board) {
  const { scope, windowAt, listed, mode = '1v1', isFinalized = true } = board
  const generationId = randomUUID()
  const snapshotId = randomUUID()
  const { sql } = database
  const provenance = { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 }

  await sql`
    INSERT INTO rankings.generations
      (id, operation_id, operation_key, mode, observed_at, schedule_window_at,
       expected_next_publication_at, page_depth, source, source_contract_version, finalized, provenance)
    VALUES (${generationId}, ${randomUUID()}, ${`day-boards-test:${randomUUID()}`}, ${mode}, ${windowAt}, ${windowAt},
      ${new Date(windowAt.getTime() + hourMs)}, 1, 'brawlhalla-v1-ranked-leaderboard', 2, false, ${sql.json(provenance)})
  `

  await sql`
    INSERT INTO rankings.snapshots (id, generation_id, mode, scope, row_count)
    VALUES (${snapshotId}, ${generationId}, ${mode}, ${scope}, ${listed.length})
  `

  for (const [index, { id, teammateId = null, rating, wins, losses = 10, tier = 'Diamond' }] of listed.entries()) {
    const rank = index + 1

    await sql`
      INSERT INTO rankings.snapshot_rows
        (snapshot_id, mode, ordinal, standing, source_rank, identity_kind, player_one_id, player_one_name,
         player_two_id, player_two_name, region, rating, peak_rating, wins, losses, tier)
      VALUES (${snapshotId}, ${mode}, ${rank}, ${rank}, ${rank}, ${identityKinds[mode]}, ${id}, ${`Player ${id}`},
        ${teammateId}, ${teammateId && `Player ${teammateId}`},
        ${scope === 'all' ? 'EU' : scope}, ${rating}, ${rating}, ${wins}, ${losses}, ${tier})
    `
  }

  if (isFinalized) {
    await sql`UPDATE rankings.generations SET finalized = true WHERE id = ${generationId}`
  }
}

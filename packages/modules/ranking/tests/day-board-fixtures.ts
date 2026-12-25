import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode, RegionalLeaderboardScope } from '../domain/leaderboard-source'

export type Listed = {
  id: number
  teammateId?: number
  // the region of the board when left out, or EU on the global one
  region?: RegionalLeaderboardScope
  // the place in the list when left out
  sourceRank?: number
  rating: number
  // the peak of the generation when left out
  peakRating?: number
  wins: number
  losses?: number
  tier?: string
}

type Generation = {
  windowAt: Date
  boards: Partial<Record<LeaderboardScope, Listed[]>>
  mode?: LeaderboardMode
  publicationIntervalMs?: number
  // the peak of every row without its own. their rating when left out
  peakRating?: number
  // false for a generation that is still being written
  isFinalized?: boolean
}

export type Board = Omit<Generation, 'boards'> & { scope: LeaderboardScope; listed: Listed[] }

export const hourMs = 60 * 60 * 1000

const identityKinds: Record<LeaderboardMode, string> = {
  '1v1': 'one-vs-one-player',
  '2v2': 'fixed-two-vs-two-team',
  solo2v2: 'solo-two-vs-two-player',
  '3v3': 'three-vs-three-player',
}

function snapshotRow(snapshotId: string, mode: LeaderboardMode, scope: LeaderboardScope, listed: Listed, rank: number) {
  const { id, teammateId, rating, wins } = listed

  return {
    snapshot_id: snapshotId,
    mode,
    ordinal: rank,
    standing: rank,
    source_rank: listed.sourceRank ?? rank,
    identity_kind: identityKinds[mode],
    player_one_id: id,
    player_one_name: `Player ${id}`,
    player_two_id: teammateId ?? null,
    player_two_name: teammateId ? `Player ${teammateId}` : null,
    region: listed.region ?? (scope === 'all' ? 'EU' : scope),
    rating,
    peak_rating: listed.peakRating ?? rating,
    wins,
    losses: listed.losses ?? 10,
    tier: listed.tier ?? 'Diamond',
  }
}

// one scan, each board one page deep and listed in the order given. returns the snapshot id of each board
export async function publishGeneration(database: TestDatabase, generation: Generation): Promise<string[]> {
  const { windowAt, boards, mode = '1v1', publicationIntervalMs = hourMs, peakRating, isFinalized = true } = generation
  const generationId = randomUUID()
  const snapshotIds: string[] = []
  const { sql } = database
  const provenance = { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 }

  await sql`
    INSERT INTO rankings.generations
      (id, operation_id, operation_key, mode, observed_at, schedule_window_at,
       expected_next_publication_at, page_depth, source, source_contract_version, finalized, provenance)
    VALUES (${generationId}, ${randomUUID()}, ${`board-test:${randomUUID()}`}, ${mode}, ${windowAt}, ${windowAt},
      ${new Date(windowAt.getTime() + publicationIntervalMs)}, 1, 'brawlhalla-v1-ranked-leaderboard', 2, false,
      ${sql.json(provenance)})
  `

  for (const [scope, listed] of Object.entries(boards) as Array<[LeaderboardScope, Listed[]]>) {
    const snapshotId = randomUUID()
    const rows = listed.map((row, index) => snapshotRow(snapshotId, mode, scope, { peakRating, ...row }, index + 1))

    await sql`
      INSERT INTO rankings.snapshots (id, generation_id, mode, scope, row_count)
      VALUES (${snapshotId}, ${generationId}, ${mode}, ${scope}, ${rows.length})
    `

    if (rows.length > 0) {
      await sql`INSERT INTO rankings.snapshot_rows ${sql(rows)}`
    }

    snapshotIds.push(snapshotId)
  }

  if (isFinalized) {
    await sql`UPDATE rankings.generations SET finalized = true WHERE id = ${generationId}`
  }

  return snapshotIds
}

// a scan with one board, whose snapshot id it returns
export async function publishBoard(database: TestDatabase, { scope, listed, ...generation }: Board): Promise<string> {
  const [snapshotId] = await publishGeneration(database, { ...generation, boards: { [scope]: listed } })

  return snapshotId
}

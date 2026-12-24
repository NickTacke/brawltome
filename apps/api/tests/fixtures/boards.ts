import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'

type BoardMode = '1v1' | '2v2' | 'solo2v2'

export type BoardEntry = { id: number; teammateId?: number; region: string; rating: number; tier?: string }

const identityKinds: Record<BoardMode, string> = {
  '1v1': 'one-vs-one-player',
  '2v2': 'fixed-two-vs-two-team',
  solo2v2: 'solo-two-vs-two-player',
}

function boardRow(
  snapshotId: string,
  mode: BoardMode,
  rank: number,
  { id, teammateId, region, rating, tier = 'Diamond' }: BoardEntry,
) {
  return {
    snapshot_id: snapshotId,
    mode,
    ordinal: rank,
    standing: rank,
    source_rank: rank,
    identity_kind: identityKinds[mode],
    player_one_id: id,
    player_one_name: `Captured ${id}`,
    player_two_id: teammateId ?? null,
    player_two_name: teammateId === undefined ? null : `Captured ${teammateId}`,
    region,
    rating,
    peak_rating: Math.max(rating, 2_600),
    wins: 40,
    losses: 10,
    tier,
  }
}

// one publication of a mode: a board per scope, listed in the order given
export async function publishBoards(database: TestDatabase, mode: BoardMode, boards: Record<string, BoardEntry[]>) {
  const { sql } = database
  const generationId = randomUUID()
  const observedAt = new Date('2026-11-09T12:00:00.000Z')
  const nextPublicationAt = new Date('2026-11-09T12:15:00.000Z')
  const provenance = { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 }

  await sql`
    INSERT INTO rankings.generations
      (id, operation_id, operation_key, mode, observed_at, schedule_window_at,
       expected_next_publication_at, page_depth, source, source_contract_version, finalized, provenance)
    VALUES (${generationId}, ${randomUUID()}, ${`boards-test:${mode}`}, ${mode}, ${observedAt}, ${observedAt},
      ${nextPublicationAt}, 1, 'brawlhalla-v1-ranked-leaderboard', 2, false, ${sql.json(provenance)})
  `

  for (const [scope, entries] of Object.entries(boards)) {
    const snapshotId = randomUUID()
    const rows = entries.map((entry, index) => boardRow(snapshotId, mode, index + 1, entry))

    await sql`
      INSERT INTO rankings.snapshots (id, generation_id, mode, scope, row_count)
      VALUES (${snapshotId}, ${generationId}, ${mode}, ${scope}, ${rows.length})
    `

    await sql`INSERT INTO rankings.snapshot_rows ${sql(rows)}`
  }

  await sql`UPDATE rankings.generations SET finalized = true WHERE id = ${generationId}`
}

import type { Sql } from '@brawltome/foundation'
import type { PlayerValhallanEvidence } from '../domain/leaderboard-views'

type ValhallanRow = { mode: '1v1' | '2v2' | 'solo2v2'; player_one_id: number; player_two_id: number | null }

function readValhallanRows(sql: Sql, brawlhallaIds: readonly number[]) {
  const asked = sql`ANY(${[...brawlhallaIds]}::integer[])`

  return sql<ValhallanRow[]>`
    WITH latest_global AS (
      SELECT DISTINCT ON (snapshot.mode) snapshot.id, snapshot.mode
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
        AND snapshot.mode IN ('1v1', '2v2', 'solo2v2')
        AND snapshot.scope = 'all'
      ORDER BY snapshot.mode, generation.schedule_window_at DESC, generation.id DESC
    )
    SELECT row.mode, row.player_one_id, row.player_two_id
    FROM latest_global snapshot
    JOIN rankings.snapshot_rows row
      ON row.snapshot_id = snapshot.id
      AND row.mode = snapshot.mode
    WHERE row.tier LIKE 'Valhallan%'
      AND (row.player_one_id = ${asked} OR row.player_two_id = ${asked})
  `
}

function evidenceIn(rows: readonly ValhallanRow[]): PlayerValhallanEvidence {
  return {
    oneVsOne: rows.some((row) => row.mode === '1v1'),
    fixedTwoVsTwoTeams: rows.flatMap(({ mode, player_one_id, player_two_id }) =>
      mode === '2v2' && player_two_id !== null
        ? [{ brawlhallaIdOne: player_one_id, brawlhallaIdTwo: player_two_id }]
        : [],
    ),
    soloTwoVsTwo: rows.some((row) => row.mode === 'solo2v2'),
  }
}

// by brawlhalla id, without the players no board lists as Valhallan
export async function readValhallanEvidence(
  sql: Sql,
  brawlhallaIds: readonly number[],
): Promise<Map<number, PlayerValhallanEvidence>> {
  const rows = await readValhallanRows(sql, brawlhallaIds)
  const evidence = new Map<number, PlayerValhallanEvidence>()

  for (const brawlhallaId of brawlhallaIds) {
    const listed = rows.filter((row) => row.player_one_id === brawlhallaId || row.player_two_id === brawlhallaId)

    if (listed.length > 0) {
      evidence.set(brawlhallaId, evidenceIn(listed))
    }
  }

  return evidence
}

export async function readPlayerValhallanEvidence(
  client: Sql,
  brawlhallaId: number,
): Promise<PlayerValhallanEvidence | null> {
  if (!Number.isSafeInteger(brawlhallaId) || brawlhallaId < 1) {
    throw new Error('brawlhallaId must be positive')
  }

  const evidence = await readValhallanEvidence(client, [brawlhallaId])

  return evidence.get(brawlhallaId) ?? null
}

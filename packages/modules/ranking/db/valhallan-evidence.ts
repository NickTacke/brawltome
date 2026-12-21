import type { Sql } from '@brawltome/foundation'
import type { PlayerValhallanEvidence } from '../domain/leaderboard-views'

export async function readPlayerValhallanEvidence(
  client: Sql,
  brawlhallaId: number,
): Promise<PlayerValhallanEvidence | null> {
  if (!Number.isSafeInteger(brawlhallaId) || brawlhallaId < 1) {
    throw new Error('brawlhallaId must be positive')
  }

  const rows = await client<
    Array<{
      mode: '1v1' | '2v2' | 'solo2v2'
      player_one_id: number
      player_two_id: number | null
    }>
  >`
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
        AND (row.player_one_id = ${brawlhallaId} OR row.player_two_id = ${brawlhallaId})
    `

  if (rows.length === 0) {
    return null
  }

  return {
    oneVsOne: rows.some((row) => row.mode === '1v1'),
    fixedTwoVsTwoTeams: rows
      .filter(
        (row): row is typeof row & { mode: '2v2'; player_two_id: number } =>
          row.mode === '2v2' && row.player_two_id !== null,
      )
      .map((row) => ({ brawlhallaIdOne: row.player_one_id, brawlhallaIdTwo: row.player_two_id })),
    soloTwoVsTwo: rows.some((row) => row.mode === 'solo2v2'),
  }
}

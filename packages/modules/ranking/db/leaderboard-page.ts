import type { Queryable, Sql } from '@brawltome/foundation'
import type { StandingCounts } from '../domain/day-change'
import { dayChangeOf } from '../domain/day-change'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import type { LeaderboardView, LeaderboardViewEntry } from '../domain/leaderboard-views'
import type { BoardPageInput, BoardReadOptions } from './board-request'
import { boundedPagination, validateMode, validateScope } from './board-request'
import type { SnapshotRow } from './board-snapshot'
import { publishedProvenance } from './board-snapshot'
import { readDayAgoStandings } from './day-ago-standings'
import { rowsByRating } from './rows-by-rating'
import type { StoredIdentityRow } from './stored-identity'
import { publishedIdentity } from './stored-identity'

type ShownSnapshot = SnapshotRow & { schedule_window_at: Date }

type StandingRow = StoredIdentityRow & {
  identity_key: string
  standing: number
  source_rank: number
  region: RegionalLeaderboardScope
  rating: number
  peak_rating: number | null
  wins: number
  losses: number
  tier: string | null
}

// a global board that carries a region from an earlier scan is only as fresh as that region
function carriesStaleRegions(snapshot: SnapshotRow): boolean {
  const staleRegions = snapshot.provenance.staleRegions

  return snapshot.scope === 'all' && Array.isArray(staleRegions) && staleRegions.length > 0
}

// a few players play twice as much as anyone else, so the highest count itself says little about the board
async function readHighGames(sql: Queryable, snapshotId: string): Promise<number> {
  const [board] = await sql<Array<{ high_games: number | null }>>`
    SELECT percentile_disc(0.98) WITHIN GROUP (ORDER BY wins + losses) AS high_games
    FROM rankings.snapshot_rows
    WHERE snapshot_id = ${snapshotId}
  `

  return board?.high_games ?? 0
}

function viewEntry(row: StandingRow, dayAgo: StandingCounts | undefined): LeaderboardViewEntry {
  return {
    standing: row.standing,
    sourceRank: row.source_rank,
    identity: publishedIdentity(row),
    region: row.region,
    rating: row.rating,
    peakRating: row.peak_rating,
    wins: row.wins,
    losses: row.losses,
    games: row.wins + row.losses,
    tier: row.tier,
    dayChange: dayChangeOf({ ...row, peakRating: row.peak_rating }, dayAgo),
  }
}

export async function readLeaderboardPage(
  client: Sql,
  input: BoardPageInput,
  options: BoardReadOptions,
): Promise<LeaderboardView> {
  validateMode(input.mode)
  validateScope(input.region)
  const { page, pageSize } = boundedPagination(input.page, input.pageSize)

  // one repeatable-read snapshot, so retention can't delete the selected snapshot between the metadata read and
  // the row read
  return client.begin('isolation level repeatable read read only', async (sql) => {
    const [snapshot] = await sql<ShownSnapshot[]>`
      SELECT snapshot.id AS snapshot_id, snapshot.generation_id, snapshot.mode, snapshot.scope,
             generation.observed_at, generation.published_at, generation.expected_next_publication_at,
             generation.schedule_window_at,
             generation.page_depth, generation.source, generation.source_contract_version,
             generation.provenance, snapshot.row_count,
             (
               SELECT max(failure.checked_at)
               FROM rankings.collection_failures failure
               WHERE failure.mode = snapshot.mode
                 AND (
                   failure.scope = 'all'
                   OR snapshot.scope = 'all'
                   OR failure.scope = snapshot.scope
                 )
                 AND failure.schedule_window_at >= generation.schedule_window_at
             ) AS latest_failure_at
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND snapshot.mode = ${input.mode}
        AND snapshot.scope = ${input.region}
        AND (${input.snapshotId ?? null}::uuid IS NULL OR snapshot.id = ${input.snapshotId ?? null})
      ORDER BY generation.schedule_window_at DESC, generation.id DESC
      LIMIT 1
    `

    await options.afterMetadataRead?.()
    if (!snapshot) {
      return {
        status: 'unavailable',
        reason: input.snapshotId ? 'snapshot_not_found' : 'not_yet_published',
        mode: input.mode,
        page,
        pageSize,
      }
    }

    const offset = (page - 1) * pageSize

    const entries = await sql<StandingRow[]>`
      SELECT rating_standing AS standing, source_rank, identity_key, identity_kind, player_one_id, player_one_name,
             player_two_id, player_two_name, region, rating, peak_rating, wins, losses, tier
      FROM (${rowsByRating(sql, snapshot.snapshot_id)}) ranked
      ORDER BY rating_standing
      OFFSET ${offset}
      LIMIT ${pageSize}
    `

    const highGames = await readHighGames(sql, snapshot.snapshot_id)

    const dayAgo = await readDayAgoStandings(
      sql,
      snapshot,
      entries.map((entry) => entry.identity_key),
    )

    const now = input.now ?? new Date()

    const stale =
      now >= snapshot.expected_next_publication_at ||
      (snapshot.latest_failure_at !== null && snapshot.latest_failure_at > snapshot.published_at) ||
      carriesStaleRegions(snapshot)

    return {
      status: stale ? 'stale' : 'fresh',
      snapshotId: snapshot.snapshot_id,
      generationId: snapshot.generation_id,
      mode: snapshot.mode,
      region: snapshot.scope,
      observedAt: snapshot.observed_at.toISOString(),
      publishedAt: snapshot.published_at.toISOString(),
      expectedNextPublicationAt: snapshot.expected_next_publication_at.toISOString(),
      provenance: publishedProvenance(snapshot),
      page,
      pageSize,
      hasMore: offset + entries.length < snapshot.row_count,
      totalRows: snapshot.row_count,
      highGames,
      entries: entries.map((entry) => viewEntry(entry, dayAgo.get(entry.identity_key))),
    }
  })
}

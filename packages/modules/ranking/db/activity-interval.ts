import type { Queryable } from '@brawltome/foundation'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import type { RecentActivityView } from '../domain/leaderboard-views'
import type { ComparedSnapshots } from './activity-rows'
import type { SnapshotRow } from './board-snapshot'

type ActivityIntervalRow = Extract<SnapshotRow, { source: 'brawlhalla-v1-ranked-leaderboard' }> & {
  schedule_window_at: Date
  previous_snapshot_id: string
  previous_observed_at: Date
  previous_provenance: Record<string, unknown> | null
  previous_schedule_window_at: Date | null
}

type ActivityIntervalLookupRow = Omit<ActivityIntervalRow, 'previous_snapshot_id' | 'previous_observed_at'> & {
  previous_snapshot_id: string | null
  previous_observed_at: Date | null
  has_earlier_scans: boolean
}

type ActivityInterval =
  | { status: 'found'; interval: ActivityIntervalRow }
  | { status: 'unavailable'; reason: Extract<RecentActivityView, { status: 'unavailable' }>['reason'] }

type ActivityIntervalInput = { mode: LeaderboardMode; region: LeaderboardScope; snapshotId?: string }

// scans land about hourly and at uneven times, so a closer one covers too little play to stand for the last hour
const shortestComparedSpan = '45 minutes'
// further back, the comparison no longer reads as recent play
const longestComparedSpan = '2 hours'
// scans this old only show the board had history, not that the collector skipped a scan
const scanGapLookback = '6 hours'

// each region publishes on its own, so only scans of the asked board count and a failing region keeps its own age.
// scans before the range, up to six hours back, mean the collector skipped scans; without them the board is too
// new to compare
export async function readActivityInterval(sql: Queryable, input: ActivityIntervalInput): Promise<ActivityInterval> {
  const [row] = await sql<ActivityIntervalLookupRow[]>`
    WITH board_scans AS (
      SELECT snapshot.id AS snapshot_id, snapshot.generation_id, snapshot.mode, snapshot.scope,
             generation.observed_at, generation.schedule_window_at, generation.published_at,
             generation.expected_next_publication_at, generation.page_depth, generation.source,
             generation.source_contract_version, generation.provenance, snapshot.row_count
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
        AND snapshot.mode = ${input.mode}
        AND snapshot.scope = ${input.region}
    ), current_endpoint AS (
      SELECT scan.*
      FROM board_scans scan
      WHERE ${input.snapshotId ?? null}::uuid IS NULL OR scan.snapshot_id = ${input.snapshotId ?? null}
      ORDER BY scan.schedule_window_at DESC, scan.generation_id DESC
      LIMIT 1
    )
    SELECT current_endpoint.*,
           previous_scan.snapshot_id AS previous_snapshot_id,
           previous_scan.observed_at AS previous_observed_at,
           previous_scan.provenance AS previous_provenance,
           previous_scan.schedule_window_at AS previous_schedule_window_at,
           EXISTS (
             SELECT 1
             FROM board_scans earlier_scan
             WHERE earlier_scan.schedule_window_at < current_endpoint.schedule_window_at - ${longestComparedSpan}::interval
               AND earlier_scan.schedule_window_at >= current_endpoint.schedule_window_at - ${scanGapLookback}::interval
           ) AS has_earlier_scans
    FROM current_endpoint
    LEFT JOIN LATERAL (
      SELECT scan.snapshot_id, scan.observed_at, scan.provenance, scan.schedule_window_at
      FROM board_scans scan
      WHERE scan.schedule_window_at <= current_endpoint.schedule_window_at - ${shortestComparedSpan}::interval
        AND scan.schedule_window_at >= current_endpoint.schedule_window_at - ${longestComparedSpan}::interval
      ORDER BY scan.schedule_window_at DESC, scan.generation_id DESC
      LIMIT 1
    ) previous_scan ON true
  `

  if (!row) {
    return { status: 'unavailable', reason: 'not_enough_history' }
  }

  const { previous_snapshot_id: previousSnapshotId, previous_observed_at: previousObservedAt } = row

  if (previousSnapshotId === null || previousObservedAt === null) {
    return { status: 'unavailable', reason: row.has_earlier_scans ? 'scan_gap' : 'not_enough_history' }
  }

  const interval = { ...row, previous_snapshot_id: previousSnapshotId, previous_observed_at: previousObservedAt }

  return { status: 'found', interval }
}

function staleRegionsOf(provenance: Record<string, unknown> | null): string[] {
  const staleRegions = provenance?.staleRegions

  return Array.isArray(staleRegions) ? staleRegions.filter((region) => typeof region === 'string') : []
}

type CarriedBoard = { windowAt: Date; region: string }

function carriedBoardsOf(interval: ActivityIntervalRow): CarriedBoard[] {
  const current = staleRegionsOf(interval.provenance).map((region) => ({
    windowAt: interval.schedule_window_at,
    region,
  }))

  const previousWindowAt = interval.previous_schedule_window_at

  if (!previousWindowAt) {
    return current
  }

  const previous = staleRegionsOf(interval.previous_provenance).map((region) => ({
    windowAt: previousWindowAt,
    region,
  }))

  return [...current, ...previous]
}

// a global board carried the region's latest board from before its own window, so that is the board to look up
async function readCarriedSnapshotIds(
  sql: Queryable,
  mode: LeaderboardMode,
  carried: CarriedBoard[],
): Promise<string[]> {
  const windows = carried.map(({ windowAt }) => windowAt.toISOString())
  const regions = carried.map(({ region }) => region)

  const rows = await sql<Array<{ snapshot_id: string }>>`
    SELECT DISTINCT ON (carried.window_at, carried.scope) snapshot.id AS snapshot_id
    FROM unnest(${windows}::timestamptz[], ${regions}::text[]) AS carried(window_at, scope)
    JOIN rankings.snapshots snapshot ON snapshot.mode = ${mode} AND snapshot.scope = carried.scope
    JOIN rankings.generations generation
      ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
    WHERE generation.finalized
      AND generation.source = 'brawlhalla-v1-ranked-leaderboard'
      AND generation.schedule_window_at < carried.window_at
    ORDER BY carried.window_at, carried.scope, generation.schedule_window_at DESC, generation.id DESC
  `

  return rows.map(({ snapshot_id }) => snapshot_id)
}

// a global board carries a failed region's board from an earlier scan, so comparing either end of the interval with
// it would show no games during the outage and all of them in the scan where the region comes back
export async function readComparedSnapshots(sql: Queryable, interval: ActivityIntervalRow): Promise<ComparedSnapshots> {
  const carried = carriedBoardsOf(interval)
  const carriedSnapshotIds = carried.length > 0 ? await readCarriedSnapshotIds(sql, interval.mode, carried) : []

  return {
    currentSnapshotId: interval.snapshot_id,
    previousSnapshotId: interval.previous_snapshot_id,
    carriedSnapshotIds,
  }
}

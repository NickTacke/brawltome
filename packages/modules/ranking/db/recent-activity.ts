import type { Sql } from '@brawltome/foundation'
import type { RecentActivityView } from '../domain/leaderboard-views'
import { readActivityInterval, readComparedSnapshots } from './activity-interval'
import type { ActivityRow } from './activity-rows'
import { activityColumns, activityEntry, playedRows } from './activity-rows'
import type { BoardPageInput, BoardReadOptions } from './board-request'
import { boundedPagination, validateMode, validateScope } from './board-request'
import { publishedProvenance } from './board-snapshot'

type ActivityStandingRow = ActivityRow & { total_count: number }

export async function readRecentActivity(
  client: Sql,
  input: BoardPageInput,
  options: BoardReadOptions,
): Promise<RecentActivityView> {
  validateMode(input.mode)
  validateScope(input.region)
  const { page, pageSize } = boundedPagination(input.page, input.pageSize)

  // one repeatable-read snapshot, so retention can't delete the selected snapshot between the metadata read and
  // the row read
  return client.begin('isolation level repeatable read read only', async (sql) => {
    const lookup = await readActivityInterval(sql, input)

    await options.afterMetadataRead?.()
    if (lookup.status === 'unavailable') {
      return {
        status: 'unavailable',
        reason: lookup.reason,
        mode: input.mode,
        region: input.region,
        page,
        pageSize,
      }
    }

    const { interval } = lookup
    const compared = await readComparedSnapshots(sql, interval)
    const offset = (page - 1) * pageSize

    const entries = await sql<ActivityStandingRow[]>`
      SELECT ${activityColumns(sql)},
             (count(*) OVER ())::integer AS total_count
      ${playedRows(sql, compared)}
      ORDER BY current.rating_standing
      OFFSET ${offset}
      LIMIT ${pageSize}
    `

    let totalRows = entries[0]?.total_count ?? 0

    if (entries.length === 0 && offset > 0) {
      const [count] = await sql<Array<{ total_count: number }>>`
        SELECT count(*)::integer AS total_count
        ${playedRows(sql, compared)}
      `

      totalRows = count?.total_count ?? 0
    }

    const now = input.now ?? new Date()

    const publicationIntervalMs =
      interval.expected_next_publication_at.getTime() - interval.schedule_window_at.getTime()

    const stale = now.getTime() >= interval.expected_next_publication_at.getTime() + publicationIntervalMs
    const provenance = publishedProvenance(interval)

    if (provenance.source !== 'brawlhalla-v1-ranked-leaderboard') {
      throw new Error('recent activity requires official leaderboard provenance')
    }

    return {
      status: stale ? 'stale' : 'fresh',
      mode: interval.mode,
      region: interval.scope,
      currentSnapshotId: interval.snapshot_id,
      previousObservedAt: interval.previous_observed_at.toISOString(),
      currentObservedAt: interval.observed_at.toISOString(),
      publishedAt: interval.published_at.toISOString(),
      expectedNextPublicationAt: interval.expected_next_publication_at.toISOString(),
      provenance,
      page,
      pageSize,
      hasMore: offset + entries.length < totalRows,
      totalRows,
      entries: entries.map(activityEntry),
    }
  })
}

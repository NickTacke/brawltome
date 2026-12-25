import type { Sql } from '@brawltome/foundation'
import type { ArtJobKind } from './art-lease'

export type ReplayQueueInspection = {
  jobsByStatus: Record<'pending' | 'processing' | 'completed' | 'failed', number>
  // 0 when nothing waits
  oldestPendingAgeMs: number
  // the oldest match whose art waits to be drawn; 0 when none does
  oldestArtPendingAgeMs: number
  // art jobs that failed for good in the last day and that no later job has replaced
  failedArtJobs: Record<ArtJobKind, number>
}

export async function inspectReplayQueue(sql: Sql): Promise<ReplayQueueInspection> {
  const counts = await sql<Array<{ status: keyof ReplayQueueInspection['jobsByStatus']; count: number }>>`
    SELECT status, count(*)::int AS count FROM replays.jobs GROUP BY status
  `

  const [oldest] = await sql<Array<{ ageMs: number | null }>>`
    SELECT (extract(epoch FROM clock_timestamp() - min(created_at)) * 1000)::bigint AS "ageMs"
    -- re-parses after a new build and low priority parses may wait for hours by design, so they don't count
    FROM replays.jobs WHERE status = 'pending' AND kind IN ('parse', 'extract') AND NOT is_low_priority
  `

  // someone is waiting on a match's art; predraws and warms run in the background. a job whose worker died keeps
  // its claim until another worker takes it, so an expired lease counts as waiting
  const [oldestArt] = await sql<Array<{ ageMs: number | null }>>`
    SELECT (extract(epoch FROM clock_timestamp() - min(created_at)) * 1000)::bigint AS "ageMs"
    FROM replays.art_jobs
    WHERE kind = 'match' AND NOT is_low_priority
      AND (status = 'pending' OR (status = 'processing' AND lease_expires_at <= clock_timestamp()))
  `

  // a match without animations in its line can't be drawn, so nobody has to look at it
  const failedArt = await sql<Array<{ kind: ArtJobKind; count: number }>>`
    SELECT job.kind, count(*)::int AS count
    FROM replays.art_jobs AS job
    WHERE job.status = 'failed' AND job.updated_at > clock_timestamp() - interval '1 day'
      AND job.failure->>'code' <> 'no-animations'
      AND NOT EXISTS (
        SELECT 1 FROM replays.art_jobs AS later
        WHERE later.kind = job.kind AND later.patch = job.patch
          AND later.match_id IS NOT DISTINCT FROM job.match_id AND later.created_at > job.created_at
      )
    GROUP BY job.kind
  `

  const failedArtJobs = { match: 0, warm: 0, predraw: 0 }

  for (const { kind, count } of failedArt) {
    failedArtJobs[kind] = count
  }

  const jobsByStatus = { pending: 0, processing: 0, completed: 0, failed: 0 }

  for (const { status, count } of counts) {
    jobsByStatus[status] = count
  }

  return {
    jobsByStatus,
    oldestPendingAgeMs: Number(oldest?.ageMs ?? 0),
    oldestArtPendingAgeMs: Number(oldestArt?.ageMs ?? 0),
    failedArtJobs,
  }
}

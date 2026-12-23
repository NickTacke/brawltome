import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ArtJobKind } from './art-lease'
import { queueArtForFormat, queueFirstPatchArt } from './art-queue'
import { replayKey } from './keys'
import { FILE_GRACE_DAYS } from './limits'
import { deleteLineAndCopies } from './line-copies'
import type { ReplaysDeps, WorkerReport } from './model'
import { comparePatchesNewestFirst } from './patches'

// replay files live as long as their patch's game folder lives on the replay vm. the worker's claims say which
// patches it runs, and they start this cleanup; with no claims (the worker is down) nothing is ever deleted

// the newest patches by version, the ones the worker's game folders most likely still hold; their files are never
// deleted, whatever the dates say
const KEPT_PATCHES = 2

// a build never seen before queues a re-parse of every match whose file and line are kept; with an art bucket, a new
// patch queues its warm and predraw jobs and a new art format re-exports the matches drawn in another
export async function noteWorkerReport(
  deps: Pick<ReplaysDeps, 'database' | 'artStore'>,
  report: WorkerReport,
): Promise<{ isNewBuild: boolean }> {
  const sql = deps.database.sql

  await notePatches(sql, [...report.patches, ...(report.libraryPatches ?? [])])

  if (deps.artStore) {
    // only for patches with a process running: a patch from the library has too few matches for a whole patch's art, so
    // each of its matches is drawn by itself. decided from the art jobs, not from worker_reports, which holds patches
    // reported before there was art
    for (const patch of report.patches) {
      await queueFirstPatchArt(sql, 'warm', patch)
    }

    await queueNewestPredraw(sql, report)

    if (report.artFormat !== null) {
      await noteArtFormat(sql, report.artFormat)
    }
  }

  return noteBuild(sql, report.build)
}

// only for the newest patch, as an older one has too few matches left to come. a worker that draws no sets reports no
// format for them
async function queueNewestPredraw(sql: Sql, report: WorkerReport): Promise<void> {
  const [newestPatch] = [...report.patches].sort(comparePatchesNewestFirst)

  if (newestPatch && report.setFormat) {
    await queueFirstPatchArt(sql, 'predraw', newestPatch)
  }
}

// in order, so two claims at once lock the rows alike. the worker claims every two seconds and files are kept by the
// day, so a row is written at most once a minute
async function notePatches(sql: Sql, patches: string[]): Promise<void> {
  await sql`
    INSERT INTO replays.worker_reports (patch)
    SELECT DISTINCT patch FROM unnest(${patches}::text[]) AS reported (patch) ORDER BY patch
    ON CONFLICT (patch) DO UPDATE SET last_reported_at = clock_timestamp()
      WHERE worker_reports.last_reported_at < clock_timestamp() - interval '1 minute'
  `
}

// one transaction, so a format is only recorded once its matches are queued, and a failed re-queue runs again on
// the next report
async function noteArtFormat(sql: Sql, format: number): Promise<void> {
  await sql.begin(async (transaction) => {
    const inserted = await transaction`
      INSERT INTO replays.art_formats (format) VALUES (${format}) ON CONFLICT DO NOTHING
    `

    if (inserted.count === 1) {
      await queueArtForFormat(transaction, format)
    }
  })
}

// one transaction, so a build is only recorded once its re-parses are queued
async function noteBuild(sql: Sql, build: string): Promise<{ isNewBuild: boolean }> {
  return sql.begin(async (transaction) => {
    const inserted = await transaction`
      INSERT INTO replays.builds (build) VALUES (${build}) ON CONFLICT DO NOTHING
    `

    if (inserted.count === 0) {
      return { isNewBuild: false }
    }

    await queueReparses(transaction, build)

    return { isNewBuild: true }
  })
}

// patch by patch, as the worker loads a game anew for each change of old patch, and jobs go in the order they came
async function queueReparses(transaction: TransactionSql, build: string): Promise<void> {
  await transaction`
    INSERT INTO replays.jobs (digest, kind)
    SELECT match.digest, 'reparse'
    FROM replays.matches AS match
    JOIN replays.replay_files AS file ON file.digest = match.digest
    WHERE file.deleted_at IS NULL AND match.merged_into IS NULL AND match.build <> ${build}
      AND match.timeline_key IS NOT NULL
    ORDER BY file.patch, file.digest
    ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

// at most once a day; claims call this
export async function cleanupIfDue(deps: ReplaysDeps, now: Date): Promise<void> {
  const due = await deps.database.sql`
    UPDATE replays.maintenance SET last_run_at = ${now}
    WHERE name = 'file-cleanup' AND last_run_at <= ${now}::timestamptz - interval '1 day'
  `

  if (due.count === 1) {
    await cleanupReplayFiles(deps, now)
  }
}

// files whose patch the worker stopped running FILE_GRACE_DAYS ago, and files that never became a match, once they
// and their extract's last request are as old. matches stay, and match-expiry.ts says how long their lines do. returns how many files went
export async function cleanupReplayFiles(deps: ReplaysDeps, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - FILE_GRACE_DAYS * 24 * 60 * 60 * 1000)
  const keptPatches = await newestPatches(deps.database.sql)

  // first, so a file whose extract goes now goes with it below
  await expireExtracts(deps, cutoff)

  const expired = await deps.database.sql<Array<{ digest: string }>>`
    SELECT file.digest FROM replays.replay_files AS file
    WHERE ${isExpired(deps.database.sql, cutoff, keptPatches)}
  `

  let deleted = 0

  for (const { digest } of expired) {
    if (await deleteExpiredFile(deps, digest, { cutoff, keptPatches, now })) {
      deleted += 1
    }
  }

  return deleted
}

type ExpiryRun = { cutoff: Date; keptPatches: string[]; now: Date }

// the file is read again under its row's lock, because a request may have arrived since the list above: such a
// request either shows up here, and the file stays, or waits for this commit and then puts the bytes back itself.
// the lock comes first in a statement of its own: a statement that waited on a lock still reads other tables as
// they were when it started, so it would miss the extract or job a request committed meanwhile
async function deleteExpiredFile(deps: ReplaysDeps, digest: string, run: ExpiryRun): Promise<boolean> {
  return deps.database.sql.begin(async (transaction) => {
    await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${digest} FOR UPDATE`

    const [file] = await transaction<Array<{ digest: string }>>`
      SELECT file.digest FROM replays.replay_files AS file
      WHERE file.digest = ${digest} AND ${isExpired(transaction, run.cutoff, run.keptPatches)}
    `

    if (!file) {
      return false
    }

    await transaction`UPDATE replays.replay_files SET deleted_at = ${run.now} WHERE digest = ${digest}`

    // last, so nothing between the bytes going and the row saying so can fail and leave a live row without its file
    await deps.objectStore.delete(replayKey(digest))

    return true
  })
}

// a live file whose patch the worker stopped running before the cutoff, or one as old that became neither a match
// nor an extract and has no job left
function isExpired(sql: Sql | TransactionSql, cutoff: Date, keptPatches: string[]) {
  return sql`
    file.deleted_at IS NULL
    AND (
      (file.patch IN (SELECT patch FROM replays.worker_reports WHERE last_reported_at < ${cutoff})
        AND NOT file.patch = ANY(${keptPatches}::text[]))
      OR (file.created_at < ${cutoff}
        AND NOT EXISTS (SELECT 1 FROM replays.matches WHERE digest = file.digest)
        AND NOT EXISTS (SELECT 1 FROM replays.extracts WHERE digest = file.digest)
        AND NOT EXISTS (SELECT 1 FROM replays.jobs WHERE digest = file.digest AND status IN ('pending', 'processing')))
    )
  `
}

// an extract nobody asked for since the cutoff, and that no job still works on, with its line and the data and
// timeline trimmed from it. the row goes first, so a request arriving meanwhile starts a new extract instead of
// finding one whose line is gone
async function expireExtracts(deps: ReplaysDeps, cutoff: Date): Promise<void> {
  const expired = await deps.database.sql<Array<{ digest: string; build: string | null; lineKey: string | null }>>`
    DELETE FROM replays.extracts AS extract
    WHERE extract.requested_at < ${cutoff}
      AND NOT EXISTS (SELECT 1 FROM replays.jobs WHERE digest = extract.digest AND status IN ('pending', 'processing'))
    RETURNING extract.digest, extract.build, extract.line_key AS "lineKey"
  `

  for (const { digest, build, lineKey } of expired) {
    if (!build || !lineKey) {
      continue
    }

    await deleteLineAndCopies(deps.objectStore, { digest, build, lineKey, matchId: null })
  }
}

async function newestPatches(sql: Sql): Promise<string[]> {
  const reports = await sql<Array<{ patch: string }>>`SELECT patch FROM replays.worker_reports`
  const patches = reports.map((report) => report.patch).sort(comparePatchesNewestFirst)

  return patches.slice(0, KEPT_PATCHES)
}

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

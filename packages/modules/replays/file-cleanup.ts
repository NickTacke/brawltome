import type { Sql, TransactionSql } from '@brawltome/foundation'
import { replayKey } from './domain/keys'
import { FILE_GRACE_DAYS } from './domain/limits'
import { comparePatchesNewestFirst } from './domain/patches'
import { deleteLineAndCopies } from './line-copies'
import type { ReplaysDeps } from './model'

// replay files live as long as their patch's game folder lives on the replay vm. the worker's claims say which
// patches it runs, and they start this cleanup; with no claims (the worker is down) nothing is ever deleted

// the newest patches by version, the ones the worker's game folders most likely still hold; their files are never
// deleted, whatever the dates say
const KEPT_PATCHES = 2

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

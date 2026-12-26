import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { PlayedLine } from './domain/line'
import type { ObjectStore } from './domain/object-store'
import type { Priority } from './job-priority'
import { raiseWaitingJob } from './job-priority'
import type { JobFailureCode } from './jobs'
import type { ReplayFile } from './replay-files'
import { trackReplayFile } from './replay-files'

// a replay api client's parse. the file is stored like an upload and played by the same worker. a ranked or
// unranked game becomes a BrawlTome match, and so does any game a player uploads too; the rest is kept as an extract, which
// nobody but a holder of the file can ask for, for 7 days after the last request

export type ExtractState =
  | { status: 'queued' }
  | { status: 'done'; build: string; patch: string; isReliable: boolean }
  | { status: 'failed'; failure: JobFailureCode }
  // never asked for, or kept past its 7 days
  | { status: 'gone' }

// records a request for the file's line and queues its parse, unless a match or an extract already holds the line.
// runs in the caller's transaction, so its own record of the request commits with it; store the bytes first
export async function queueExtract(
  objectStore: ObjectStore,
  transaction: TransactionSql,
  file: ReplayFile,
  priority: Priority = { isLowPriority: false },
): Promise<void> {
  // the row a completing job locks, so a job finishing now either sees this request or is seen by it
  await trackReplayFile(objectStore, transaction, file)

  if (await hasMatchLine(transaction, file.digest)) {
    return
  }

  await queueLine(transaction, file.digest, priority)
}

// for a file that is stored, whose row the caller holds
export async function queueLine(
  transaction: TransactionSql,
  digest: string,
  { isLowPriority }: Priority,
): Promise<void> {
  const [extract] = await transaction<Array<{ isDone: boolean }>>`
    INSERT INTO replays.extracts (digest) VALUES (${digest})
    ON CONFLICT (digest) DO UPDATE SET requested_at = clock_timestamp()
    RETURNING completed_at IS NOT NULL AS "isDone"
  `

  if (extract?.isDone) {
    return
  }

  // an upload's parse of the same file may be queued already; the extract waits on that one
  await transaction`
    INSERT INTO replays.jobs (digest, kind, is_low_priority) VALUES (${digest}, 'extract', ${isLowPriority})
    ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
  `

  if (!isLowPriority) {
    await raiseWaitingJob(transaction, digest)
  }
}

// pending: a job is queued or running and no line is stored yet
export async function listPendingExtracts(sql: Sql | TransactionSql, digests: readonly string[]): Promise<string[]> {
  if (digests.length === 0) {
    return []
  }

  const pending = await sql<Array<{ digest: string }>>`
    SELECT DISTINCT job.digest FROM replays.jobs AS job
    WHERE job.digest = ANY(${digests}::text[]) AND job.status IN ('pending', 'processing')
      AND NOT EXISTS (SELECT 1 FROM replays.matches WHERE digest = job.digest AND timeline_key IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM replays.extracts WHERE digest = job.digest AND completed_at IS NOT NULL)
  `

  return pending.map((row) => row.digest)
}

async function hasMatchLine(sql: Sql | TransactionSql, digest: string): Promise<boolean> {
  const [match] = await sql`SELECT 1 FROM replays.matches WHERE digest = ${digest} AND timeline_key IS NOT NULL`

  return match !== undefined
}

export type StoredLine = { lineKey: string; build: string; patch: string; isReliable: boolean }

// the match's line when the file is one, else its extract's
export async function findStoredLine(sql: Sql | TransactionSql, digest: string): Promise<StoredLine | null> {
  const [stored] = await sql<StoredLine[]>`
    SELECT timeline_key AS "lineKey", build, patch, is_reliable AS "isReliable" FROM replays.matches
    WHERE digest = ${digest} AND timeline_key IS NOT NULL
    UNION ALL
    SELECT line_key, build, patch, is_reliable FROM replays.extracts WHERE digest = ${digest} AND completed_at IS NOT NULL
    LIMIT 1
  `

  return stored ?? null
}

// a file that is a match is done, read from the match's line
export async function readExtract(sql: Sql | TransactionSql, digest: string): Promise<ExtractState> {
  const stored = await findStoredLine(sql, digest)

  if (stored) {
    return { status: 'done', build: stored.build, patch: stored.patch, isReliable: stored.isReliable }
  }

  // a job only speaks for a request the cleanup hasn't expired yet
  const [job] = await sql<Array<{ status: string; code: JobFailureCode | null }>>`
    SELECT job.status, job.failure->>'code' AS code FROM replays.jobs AS job
    WHERE job.digest = ${digest} AND EXISTS (SELECT 1 FROM replays.extracts WHERE digest = job.digest)
    ORDER BY job.created_at DESC LIMIT 1
  `

  if (job?.status === 'pending' || job?.status === 'processing') {
    return { status: 'queued' }
  }

  // not-your-match only ever ends the parse of a site upload, so it says nothing about an extract
  if (job?.status === 'failed' && job.code && job.code !== 'not-your-match') {
    return { status: 'failed', failure: job.code }
  }

  return { status: 'gone' }
}

// whether a replay api client waits on this file's line; read inside the completing job's transaction
export async function isExtractPending(transaction: TransactionSql, digest: string): Promise<boolean> {
  const [extract] = await transaction`
    SELECT 1 FROM replays.extracts WHERE digest = ${digest} AND completed_at IS NULL
  `

  return extract !== undefined
}

// a line no player owns, kept inside the completing job's transaction
export async function storeExtract(
  transaction: TransactionSql,
  stored: { digest: string; build: string; lineKey: string },
  line: PlayedLine,
): Promise<void> {
  await transaction`
    INSERT INTO replays.extracts (digest, build, patch, line_key, is_reliable, completed_at)
    VALUES (${stored.digest}, ${stored.build}, ${line.patch}, ${stored.lineKey}, ${line.reliability.isReliable},
      clock_timestamp())
    ON CONFLICT (digest) DO UPDATE SET build = excluded.build, patch = excluded.patch, line_key = excluded.line_key,
      is_reliable = excluded.is_reliable, completed_at = excluded.completed_at
  `
}

// a file that became a match answers its replay api parses from the match
export async function dropPendingExtract(transaction: TransactionSql, digest: string): Promise<void> {
  await transaction`DELETE FROM replays.extracts WHERE digest = ${digest} AND completed_at IS NULL`
}

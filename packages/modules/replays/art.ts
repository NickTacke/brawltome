import type { Sql } from '@brawltome/foundation'
import type { ArtResult, PackedArtResult } from './art-complete'
import { completeArtJob, completePackedArtJob } from './art-complete'
import type { ArtFailure, ArtJobKind, LiveArtJob } from './art-lease'
import { failExhaustedArtJobs, findLiveArtJob, finishArtWithFailure, giveBack } from './art-lease'
import { queueArtJob, queuePredrawJob, queueWarmJob } from './art-queue'
import { switchSetIndex } from './art-set-switch'
import { unstoredArtPaths } from './art-stored'
import { isLongestWaitingTurn } from './art-turn'
import type { StoreArtOutcome } from './art-upload'
import { storeArtFile } from './art-upload'
import { parseArtPath } from './domain/art/art-paths'
import {
  ART_RETRY_WAIT_SECONDS,
  LEASE_SECONDS,
  MAX_ART_PATHS_PER_CALL,
  MAX_ATTEMPTS,
  SET_WAIT_SECONDS,
} from './domain/limits'
import type { CompleteOutcome } from './jobs'
import type { ReplaysDeps, WorkerReport } from './model'
import { noteWorkerReport } from './worker-report'

// after a match is stored, the worker on VM 106 exports its legends' art: it claims an art job, asks which files the
// art bucket lacks, sends those, then the match's art pack: the manifest and the files no other match draws with. the
// worker holds no storage keys and its uploads aren't trusted: every file is checked against its path before it is
// stored, and a manifest only once the bucket or the pack has every file it names. a predraw job draws a patch's
// pre-drawn sets and its set index the same way; while the patch's index is switched on, a worker that can draw from
// sets is handed it with each match job of the patch

export type ClaimedArtJob = {
  jobId: string
  leaseToken: string
  kind: ArtJobKind
  patch: string
  matchId: string | null
  // the match's line, gzipped as stored; null for a warm or predraw job
  line: Uint8Array | null
  // the patch's set index (sets/<sha256>.json), for a match job claimed by a worker that can draw from sets
  setIndex: string | null
}

export type ReadArtOutcome =
  | { status: 'found'; bytes: Uint8Array }
  | { status: 'not-found' }
  | { status: 'refused'; reason: string }
  | { status: 'lease-lost' }

// warm jobs first, then predraw jobs, then the matches: those only public replay api keys asked for go last, those that
// show some art already after those that show none, and the newest first. now and then the one that waited longest goes
// ahead of all of them. only a worker that reports a set format is handed predraw jobs, and a set index only when its
// sets are in that format
export async function claimArtJob(deps: ReplaysDeps, report: WorkerReport): Promise<ClaimedArtJob | null> {
  if (!deps.artStore) {
    return null
  }

  await noteWorkerReport(deps, report)
  await failExhaustedArtJobs(deps.database.sql)

  const setFormat = report.setFormat ?? null
  const order = { isLongestWaitingFirst: await isLongestWaitingTurn(deps.database.sql, new Date()) }

  for (;;) {
    const job = await takeNextArtJob(deps.database.sql, setFormat !== null, order)

    if (!job) {
      return null
    }

    const claimed = {
      jobId: job.id,
      leaseToken: job.leaseToken,
      kind: job.kind,
      patch: job.patch,
      matchId: job.matchId,
    }

    if (job.kind !== 'match') {
      return { ...claimed, line: null, setIndex: null }
    }

    const line = await readLineOf(deps, job)
    const setIndex = await setIndexOf(deps.database.sql, job.patch, setFormat)

    if (line) {
      return { ...claimed, line, setIndex }
    }

    // nothing to export from, unless a re-parse replaced the line just now: the job then goes back with the new
    // one and the next turn of the loop takes it again
    const failure: ArtFailure = { code: 'export-failed', message: 'the match has no stored line' }

    await finishArtWithFailure(deps.database.sql, job, failure, null)
  }
}

// the job is taken already, so when the bucket doesn't answer it goes back for a later try instead of holding its lease
async function readLineOf(deps: ReplaysDeps, job: LiveArtJob & { leaseToken: string }): Promise<Uint8Array | null> {
  if (!job.timelineKey) {
    return null
  }

  try {
    return await deps.objectStore.get(job.timelineKey)
  } catch (error) {
    await failArtJob(deps, job.id, job.leaseToken, { code: 'worker-error', message: String(error) })

    throw error
  }
}

// a pending job that waits, for its patch's sets or its next try, is passed by until its wait is over. the newest match
// is the one stored last, not the one played last: only a site upload may know when it was played, and an old replay
// sent just now has somebody waiting all the same
async function takeNextArtJob(
  sql: Sql,
  canDrawSets: boolean,
  { isLongestWaitingFirst }: { isLongestWaitingFirst: boolean },
): Promise<(LiveArtJob & { leaseToken: string }) | null> {
  const [job] = await sql<Array<LiveArtJob & { leaseToken: string }>>`
    WITH candidate AS (
      SELECT job.id FROM replays.art_jobs AS job
      LEFT JOIN replays.matches AS match ON match.id = job.match_id
      WHERE (
          (job.status = 'pending' AND (job.wait_until IS NULL OR job.wait_until <= clock_timestamp()))
          OR (job.status = 'processing' AND job.lease_expires_at <= clock_timestamp() AND job.attempts < ${MAX_ATTEMPTS})
        )
        AND (job.kind <> 'predraw' OR ${canDrawSets})
      ORDER BY job.kind = 'warm' DESC, job.kind = 'predraw' DESC,
        CASE WHEN ${isLongestWaitingFirst} THEN job.created_at END, job.is_low_priority,
        match.art_manifest_key IS NOT NULL, match.created_at DESC, job.created_at, job.id
      FOR UPDATE OF job SKIP LOCKED
      LIMIT 1
    )
    UPDATE replays.art_jobs AS job SET status = 'processing', attempts = job.attempts + 1,
      lease_token = gen_random_uuid(), lease_expires_at = clock_timestamp() + ${LEASE_SECONDS} * interval '1 second',
      timeline_key = (SELECT timeline_key FROM replays.matches WHERE id = job.match_id), wait_until = NULL,
      claimed_at = clock_timestamp(), updated_at = clock_timestamp()
    FROM candidate WHERE job.id = candidate.id
    RETURNING job.id, job.kind, job.match_id AS "matchId", job.patch, job.attempts, job.timeline_key AS "timelineKey",
      job.lease_token AS "leaseToken"
  `

  return job ?? null
}

// render --sets refuses an index of another set format and fails the match, so a worker whose export draws another
// format than the index's, or none, draws the match as if its patch had no index. so does an index switched off
async function setIndexOf(sql: Sql, patch: string, setFormat: number | null): Promise<string | null> {
  if (setFormat === null) {
    return null
  }

  const [index] = await sql<Array<{ path: string }>>`
    SELECT path FROM replays.set_indexes WHERE patch = ${patch} AND format = ${setFormat} AND is_used
  `

  return index?.path ?? null
}

export async function missingArtFiles(
  deps: ReplaysDeps,
  jobId: string,
  leaseToken: string,
  paths: string[],
): Promise<string[] | 'lease-lost'> {
  if (paths.length > MAX_ART_PATHS_PER_CALL) {
    throw new Error(`list missing art files for job ${jobId}: ${paths.length} paths, over ${MAX_ART_PATHS_PER_CALL}`)
  }

  const job = await findLiveArtJob(deps.database.sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return 'lease-lost'
  }

  return unstoredArtPaths(deps.database.sql, paths)
}

// a render reads the groups and map files it doesn't make again to name their sheets, and a render from sets reads
// its patch's index, so only these kinds are handed out
export async function readArtFile(
  deps: ReplaysDeps,
  jobId: string,
  leaseToken: string,
  path: string,
): Promise<ReadArtOutcome> {
  const artStore = deps.artStore

  if (!artStore) {
    throw new Error(`read art file ${path} for job ${jobId}: this process has no art bucket`)
  }

  const kind = parseArtPath(path)?.kind

  if (kind !== 'art' && kind !== 'map' && kind !== 'set-index') {
    return { status: 'refused', reason: `${path} is not an art group, map file or set index` }
  }

  const job = await findLiveArtJob(deps.database.sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return { status: 'lease-lost' }
  }

  const bytes = await artStore.get(path)

  if (!bytes) {
    return { status: 'not-found' }
  }

  return { status: 'found', bytes }
}

// only worker-error is retried, and only while attempts are left
export async function failArtJob(
  deps: ReplaysDeps,
  jobId: string,
  leaseToken: string,
  failure: ArtFailure,
): Promise<boolean> {
  const job = await findLiveArtJob(deps.database.sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return false
  }

  // none left after the last try
  const nextWaitSeconds = ART_RETRY_WAIT_SECONDS[job.attempts - 1] ?? null
  const retryWaitSeconds = failure.code === 'worker-error' ? nextWaitSeconds : null
  const trimmed = { code: failure.code, message: failure.message.slice(0, 500) }
  const outcome = await finishArtWithFailure(deps.database.sql, { id: jobId, leaseToken }, trimmed, retryWaitSeconds)

  return outcome !== 'lease-lost'
}

export async function renewArtLease(deps: ReplaysDeps, jobId: string, leaseToken: string): Promise<boolean> {
  const renewed = await deps.database.sql`
    UPDATE replays.art_jobs SET lease_expires_at = clock_timestamp() + ${LEASE_SECONDS} * interval '1 second',
      updated_at = clock_timestamp()
    WHERE id = ${jobId} AND status = 'processing' AND lease_token = ${leaseToken}
      AND lease_expires_at > clock_timestamp()
  `

  return renewed.count === 1
}

// for a worker shutting down; not an attempt
export async function releaseArtJob(deps: ReplaysDeps, jobId: string, leaseToken: string): Promise<boolean> {
  return giveBack(deps.database.sql, { id: jobId, leaseToken }, { isAttempt: false, waitSeconds: 0 })
}

// the sets its patch's index names aren't all in the bucket yet, and drawing the players itself would be thrown
// away once they are. false for a lost lease or another kind
export async function waitForSets(deps: ReplaysDeps, jobId: string, leaseToken: string): Promise<boolean> {
  const job = await findLiveArtJob(deps.database.sql, jobId, leaseToken)

  if (job === 'not-found' || job === 'lease-lost' || job.kind !== 'match') {
    return false
  }

  // not an attempt, as nothing was drawn
  return giveBack(deps.database.sql, { id: jobId, leaseToken }, { isAttempt: false, waitSeconds: SET_WAIT_SECONDS })
}

export type ReplayArtJobs = {
  queue(matchId: string): Promise<void>
  queueWarm(patch: string): Promise<void>
  queuePredraw(patch: string): Promise<void>
  // false when the patch has no set index
  switchSets(patch: string, isUsed: boolean): Promise<boolean>
  claim(report: WorkerReport): Promise<ClaimedArtJob | null>
  missing(jobId: string, leaseToken: string, paths: string[]): Promise<string[] | 'lease-lost'>
  store(jobId: string, leaseToken: string, path: string, bytes: Uint8Array): Promise<StoreArtOutcome>
  read(jobId: string, leaseToken: string, path: string): Promise<ReadArtOutcome>
  complete(jobId: string, leaseToken: string, result: ArtResult): Promise<CompleteOutcome>
  completePacked(jobId: string, leaseToken: string, result: PackedArtResult): Promise<CompleteOutcome>
  fail(jobId: string, leaseToken: string, failure: ArtFailure): Promise<boolean>
  renew(jobId: string, leaseToken: string): Promise<boolean>
  release(jobId: string, leaseToken: string): Promise<boolean>
  wait(jobId: string, leaseToken: string): Promise<boolean>
}

export function createReplayArtJobs(deps: ReplaysDeps): ReplayArtJobs {
  return {
    queue: (matchId) => queueArtJob(deps, matchId),
    queueWarm: (patch) => queueWarmJob(deps, patch),
    queuePredraw: (patch) => queuePredrawJob(deps, patch),
    switchSets: (patch, isUsed) => switchSetIndex(deps, patch, isUsed),
    claim: (report) => claimArtJob(deps, report),
    missing: (jobId, leaseToken, paths) => missingArtFiles(deps, jobId, leaseToken, paths),
    store: (jobId, leaseToken, path, bytes) => storeArtFile(deps, jobId, leaseToken, path, bytes),
    read: (jobId, leaseToken, path) => readArtFile(deps, jobId, leaseToken, path),
    complete: (jobId, leaseToken, result) => completeArtJob(deps, jobId, leaseToken, result),
    completePacked: (jobId, leaseToken, result) => completePackedArtJob(deps, jobId, leaseToken, result),
    fail: (jobId, leaseToken, failure) => failArtJob(deps, jobId, leaseToken, failure),
    renew: (jobId, leaseToken) => renewArtLease(deps, jobId, leaseToken),
    release: (jobId, leaseToken) => releaseArtJob(deps, jobId, leaseToken),
    wait: (jobId, leaseToken) => waitForSets(deps, jobId, leaseToken),
  }
}

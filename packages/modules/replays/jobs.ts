import { randomUUID } from 'node:crypto'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { Fragment } from 'postgres'
import type { ReplayArtJobs } from './art'
import { createReplayArtJobs } from './art'
import { queueMatchArt, raiseWaitingArt } from './art-queue'
import { tryBestStrings } from './best-strings'
import { digestArtInputs } from './domain/art/art-inputs'
import { lineKey, replayKey } from './domain/keys'
import { LEASE_SECONDS, MAX_ATTEMPTS } from './domain/limits'
import type { PlayedLine } from './domain/line'
import { candidateKey, readReplayLine, UnknownFormatError } from './domain/line'
import type { ObjectStore } from './domain/object-store'
import { comparePatchesNewestFirst } from './domain/patches'
import { dropPendingExtract, isExtractPending } from './extracts'
import { cleanupIfDue } from './file-cleanup'
import { deleteLineAndCopies } from './line-copies'
import { noteListQueues } from './list-queue'
import { startMatchExpiry } from './match-expiry'
import { startMatchListUpkeep } from './match-list-upkeep'
import { isFilePrivate, lockReplayFile } from './match-visibility'
import type { ReplaysDeps, WorkerReport } from './model'
import type { WaitingUpload } from './ownership'
import {
  isOpenToAnyone,
  owningUploads,
  readUploaderPlayers,
  rejectWaitingUploads,
  settleUploads,
  waitingUploads,
} from './ownership'
import type { PatchReleaseDeps } from './patch-release-upkeep'
import { startPatchReleaseUpkeep } from './patch-release-upkeep'
import { readStoredLine } from './stored-json'
import { noteWorkerReport } from './worker-report'

// the worker on VM 106 claims a job, plays the replay with bh-native, and answers with the line or a failure.
// every answer is fenced by the lease, so a worker that lost its lease can't overwrite a newer attempt

export type { WorkerReport } from './model'

// parse: a site upload. extract: a replay api parse. reparse: a match's file again, after a new build
export type JobKind = 'parse' | 'extract' | 'reparse'

export type ClaimedJob = {
  jobId: string
  leaseToken: string
  kind: JobKind
  digest: string
  replayBytes: Uint8Array
}

export type JobFailureCode =
  | 'game-error'
  | 'unreadable'
  | 'never-ended'
  | 'patch-not-supported'
  | 'unknown-format'
  | 'not-your-match'
  | 'worker-error'

type JobFailure = { code: JobFailureCode; message: string }

export type CompleteOutcome = 'completed' | 'failed' | 'lease-lost' | 'not-found'

type LiveJob = { id: string; digest: string; kind: JobKind; build: string; attempts: number }

// what a played line became. a match: it was one already, somebody who may show it uploaded it, or the replay api
// asked for it.
// nothing: neither
type Kept = 'match' | 'nothing' | 'lease-lost'

// bh-native's exit codes for a replay it couldn't play
const exitFailures: Record<number, JobFailureCode> = {
  1: 'game-error',
  2: 'unreadable',
  3: 'patch-not-supported',
  4: 'never-ended',
}

// site uploads, then the replay api's parses, those of its public keys after the rest, then re-parses
export async function claimJob(deps: ReplaysDeps, report: WorkerReport): Promise<ClaimedJob | null> {
  await noteWorkerReport(deps, report)
  await cleanupIfDue(deps, new Date())
  await failExhaustedJobs(deps.database.sql)

  for (;;) {
    const job = await takeNextJob(deps.database.sql, report)

    if (!job) {
      return null
    }

    const replayBytes = await deps.objectStore.get(replayKey(job.digest))

    if (replayBytes) {
      return { ...job, replayBytes }
    }

    // the file is gone (expired with its patch), so this job can never run. marked deleted, so the next request
    // with the same bytes stores them again instead of queueing another job without a file
    await failJobAndUploads(
      deps.database.sql,
      { id: job.jobId, digest: job.digest, leaseToken: job.leaseToken },
      { code: 'unreadable', message: 'the replay file is no longer stored' },
      { isLeaseLive: true },
    )

    await deps.database.sql`
      UPDATE replays.replay_files SET deleted_at = clock_timestamp() WHERE digest = ${job.digest} AND deleted_at IS NULL
    `
  }
}

async function failExhaustedJobs(sql: Sql): Promise<void> {
  const failure: JobFailure = { code: 'worker-error', message: `no answer after ${MAX_ATTEMPTS} attempts` }

  const exhausted = await sql<FailingJob[]>`
    SELECT id, digest, lease_token AS "leaseToken" FROM replays.jobs
    WHERE status = 'processing' AND lease_expires_at <= clock_timestamp() AND attempts >= ${MAX_ATTEMPTS}
  `

  for (const job of exhausted) {
    await failJobAndUploads(sql, job, failure, { isLeaseLive: false })
  }
}

type TakenJob = Omit<ClaimedJob, 'replayBytes'>

// the re-parse is only looked for when no upload or replay api parse waits
async function takeNextJob(sql: Sql, report: WorkerReport): Promise<TakenJob | null> {
  const parse = await takeJob(sql, report.build, nextParse(sql))

  if (parse) {
    return parse
  }

  return takeJob(sql, report.build, nextReparse(sql, report))
}

// locks and takes the candidate in one statement, so two claims never take the same job
async function takeJob(sql: Sql, build: string, candidate: Fragment): Promise<TakenJob | null> {
  const [job] = await sql<TakenJob[]>`
    WITH candidate AS (${candidate})
    UPDATE replays.jobs AS job SET status = 'processing', attempts = job.attempts + 1, build = ${build},
      lease_token = gen_random_uuid(), lease_expires_at = clock_timestamp() + ${LEASE_SECONDS} * interval '1 second',
      updated_at = clock_timestamp()
    FROM candidate WHERE job.id = candidate.id
    RETURNING job.id AS "jobId", job.lease_token AS "leaseToken", job.kind, job.digest
  `

  return job ?? null
}

// a job nobody holds, or one whose holder ran out of time with attempts left
function isClaimable(sql: Sql): Fragment {
  return sql`
    (job.status = 'pending'
      OR (job.status = 'processing' AND job.lease_expires_at <= clock_timestamp() AND job.attempts < ${MAX_ATTEMPTS}))
  `
}

// site uploads, then the replay api's parses, those of its public keys after the rest
function nextParse(sql: Sql): Fragment {
  return sql`
    SELECT job.id FROM replays.jobs AS job
    WHERE job.kind IN ('parse', 'extract') AND ${isClaimable(sql)}
    ORDER BY job.kind = 'extract', job.is_low_priority, job.created_at, job.id
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  `
}

// more than the worker's loops claim at once, so one claim still finds a job while the others hold theirs
const RANKED_REPARSES = 8

function reparseOrder(sql: Sql): Fragment {
  return sql`is_uploaded DESC, is_newest_patch, listed_at DESC NULLS LAST, queued_at, id`
}

// one somebody uploaded first, then the newest. the worker plays older patches on a process of their own, so their
// matches go before the newest patch's: that process keeps playing while the others take the newest patch's, instead of
// waiting for all of them. ranked without locks first, so the sort keeps a few rows instead of every queued re-parse
function nextReparse(sql: Sql, { patches, busyPatches = [] }: WorkerReport): Fragment {
  const [newestPatch = null] = patches.toSorted(comparePatchesNewestFirst)

  return sql`
    SELECT id FROM (
      SELECT job.id, job.created_at AS queued_at, match.listed_at,
        EXISTS (SELECT 1 FROM replays.match_uploads WHERE match_id = match.id) AS is_uploaded,
        match.patch IS NOT DISTINCT FROM ${newestPatch}::text AS is_newest_patch
      FROM replays.jobs AS job
      LEFT JOIN replays.matches AS match ON match.digest = job.digest
      WHERE job.kind = 'reparse' AND ${isClaimable(sql)} AND NOT ${isOnBusyPatch(sql, busyPatches)}
      ORDER BY ${reparseOrder(sql)}
      LIMIT ${RANKED_REPARSES}
    ) AS ranked
    JOIN replays.jobs AS job USING (id)
    WHERE ${isClaimable(sql)}
    ORDER BY ${reparseOrder(sql)}
    FOR UPDATE OF job SKIP LOCKED
    LIMIT 1
  `
}

// an old patch plays one at a time and the worker would hold them all, so they stay here while it has old replays
// waiting. the statement is prepared once, so an empty list would still read every file's patch on each claim
function isOnBusyPatch(sql: Sql, busyPatches: string[]): Fragment {
  if (busyPatches.length === 0) {
    return sql`false`
  }

  return sql`
    EXISTS (SELECT 1 FROM replays.replay_files WHERE digest = job.digest AND patch = ANY(${busyPatches}::text[]))
  `
}

// a line for a replay that didn't play becomes the job's failure
export async function completeJob(
  deps: ReplaysDeps,
  input: { jobId: string; leaseToken: string; line: string },
): Promise<CompleteOutcome> {
  const job = await findLiveJob(deps.database.sql, input.jobId, input.leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return job
  }

  const parsed = readLine(input.line)

  if ('failure' in parsed) {
    const isRecorded = await failJobAndUploads(
      deps.database.sql,
      { ...job, leaseToken: input.leaseToken },
      parsed.failure,
      { isLeaseLive: true },
    )

    return isRecorded ? 'failed' : 'lease-lost'
  }

  return storeLine(deps, { ...job, leaseToken: input.leaseToken }, parsed, input.line)
}

// the art's digest is taken here, from the line parsed once, so the whole line isn't held while the old one is read
type ReadLine = { line: PlayedLine; artDigest: string | null }

function readLine(text: string): ReadLine | { failure: JobFailure } {
  try {
    const raw: unknown = JSON.parse(text)
    const line = readReplayLine(raw)

    if (line.played) {
      return { line, artDigest: digestArtInputs(raw) }
    }

    return { failure: { code: exitFailures[line.exit] ?? 'game-error', message: `bh-native exit ${line.exit}` } }
  } catch (error) {
    const message = error instanceof UnknownFormatError ? error.message : `the line doesn't parse: ${String(error)}`

    return { failure: { code: 'unknown-format', message: message.slice(0, 500) } }
  }
}

async function storeLine(
  deps: ReplaysDeps,
  job: LeasedJob,
  { line, artDigest }: ReadLine,
  rawLine: string,
): Promise<CompleteOutcome> {
  const [existing] = await deps.database.sql<ExistingMatch[]>`
    SELECT id, build, timeline_key AS "timelineKey", art_state = 'ready' AS "isArtReady"
    FROM replays.matches WHERE digest = ${job.digest}
  `

  const stored = { matchId: existing?.id ?? randomUUID(), lineKey: lineKey(job.digest, job.build, randomUUID()) }
  const isArtInputUnchanged = await isArtInputUnchangedFor(deps.objectStore, existing, artDigest)

  // written first, so a stored match always has its line; dropped again below if nothing keeps it
  await deps.objectStore.put(stored.lineKey, Bun.gzipSync(new TextEncoder().encode(rawLine)), 'application/gzip')

  const kept = await deps.database.sql.begin((transaction) =>
    keepLine(deps, transaction, job, line, { ...stored, isMatch: existing !== undefined, isArtInputUnchanged }),
  )

  if (kept === 'lease-lost') {
    await deps.objectStore.delete(stored.lineKey)

    return 'lease-lost'
  }

  if (kept === 'nothing') {
    await deps.objectStore.delete(stored.lineKey)

    return 'failed'
  }

  if (existing?.timelineKey) {
    const { id: matchId, build, timelineKey } = existing

    await deleteLineAndCopies(deps.objectStore, { digest: job.digest, build, lineKey: timelineKey, matchId })
  }

  // best effort, outside the transaction: a match whose insights fail is still stored, and the upkeep tries again
  await tryBestStrings(deps, stored.matchId)

  return 'completed'
}

type ExistingMatch = { id: string; build: string; timelineKey: string | null; isArtReady: boolean }

// whether the new line gives the art export what the match's drawn art was made from, read outside the transaction so
// no lock waits on the bucket. its old line is still stored, as it is deleted only once the new one is kept. one that
// can't be read counts as changed, so the art is drawn again
async function isArtInputUnchangedFor(
  objectStore: ObjectStore,
  existing: ExistingMatch | undefined,
  artDigest: string | null,
): Promise<boolean> {
  if (!existing?.isArtReady || !existing.timelineKey || artDigest === null) {
    return false
  }

  try {
    const oldLine = await readStoredLine(objectStore, existing.timelineKey)

    return digestArtInputs(oldLine) === artDigest
  } catch {
    return false
  }
}

type LeasedJob = LiveJob & { leaseToken: string }

type StoredLine = { matchId: string; lineKey: string; isMatch: boolean; isArtInputUnchanged: boolean }

async function keepLine(
  deps: ReplaysDeps,
  transaction: TransactionSql,
  job: LeasedJob,
  line: PlayedLine,
  stored: StoredLine,
): Promise<Kept> {
  const [locked] = await transaction<Array<{ ok: boolean }>>`
    SELECT (status = 'processing' AND lease_token = ${job.leaseToken} AND lease_expires_at > clock_timestamp()) AS ok
    FROM replays.jobs WHERE id = ${job.id} FOR UPDATE
  `

  if (!locked?.ok) {
    return 'lease-lost'
  }

  // an upload or a replay api parse of the same file takes this row too, so one arriving now is either read here
  // or, once this commits, finds the match itself
  await lockReplayFile(transaction, job.digest)

  const file = {
    playerIds: line.players.map((player) => player.brawlhallaId),
    isPrivate: await isFilePrivate(transaction, job.digest),
  }

  const uploads = await waitingUploads(transaction, job.digest)
  const players = isOpenToAnyone(file) ? new Map() : await readUploaderPlayers(deps, uploads)
  const owners = owningUploads(uploads, players, file)
  const isRequested = job.kind === 'extract' || (await isExtractPending(transaction, job.digest))

  // any game the replay api sent becomes a match with nobody as its uploader, a private one and a custom room too: its
  // art hangs on the match, and `isHidden` keeps it off every page. settling the uploads turns away anyone who didn't
  // play in a private one
  if (stored.isMatch || owners.size > 0 || isRequested) {
    await keepAsMatch(deps, transaction, { job, line, stored, uploads, owners, isRequested })
    await markCompleted(transaction, job.id)

    return 'match'
  }

  await endWithFailure(
    transaction,
    job,
    { code: 'not-your-match', message: 'nobody may show this match' },
    { isLeaseLive: true },
  )

  await transaction`UPDATE replays.replay_files SET deleted_at = clock_timestamp() WHERE digest = ${job.digest}`

  // last, still under the row's lock above: a request reviving this file waits for the commit and puts the bytes back
  await deps.objectStore.delete(replayKey(job.digest))

  return 'nothing'
}

async function keepAsMatch(
  deps: ReplaysDeps,
  transaction: TransactionSql,
  kept: {
    job: LeasedJob
    line: PlayedLine
    stored: StoredLine
    uploads: WaitingUpload[]
    owners: Set<string>
    isRequested: boolean
  },
): Promise<void> {
  const { job, line, stored } = kept
  const isUploaded = kept.owners.size > 0
  // a new build reading every match again isn't somebody sending the file, unless somebody waits on this parse
  const isKeptLonger = job.kind !== 'reparse' || kept.isRequested || isUploaded

  await writeMatch(transaction, { matchId: stored.matchId, timelineKey: stored.lineKey, isKeptLonger }, job, line)
  await settleUploads(transaction, kept.uploads, kept.owners, stored.matchId)

  const isArtNew = deps.artStore !== null && (await hasNewArt(transaction, line, stored))

  if (isArtNew && (await isArtWanted(transaction, stored.matchId, isUploaded))) {
    await queueMatchArt(transaction, stored.matchId)
  }

  // a public key may have asked for the art before the upload
  if (isUploaded) {
    await raiseWaitingArt(transaction, stored.matchId)
  }

  await transaction`UPDATE replays.replay_files SET patch = ${line.patch} WHERE digest = ${job.digest}`
  await dropPendingExtract(transaction, job.digest)
}

// a new build that changes nothing the art reads, like one that only adds sounds, leaves drawn art as it is. whether the
// art is drawn is read here, under the match's lock the write above took: since the old line was read, a job for a new
// art format may have failed it for good
async function hasNewArt(transaction: TransactionSql, line: PlayedLine, stored: StoredLine): Promise<boolean> {
  if (!line.hasTimeline) {
    return false
  }

  if (!stored.isArtInputUnchanged) {
    return true
  }

  const [match] = await transaction<Array<{ isArtReady: boolean }>>`
    SELECT art_state = 'ready' AS "isArtReady" FROM replays.matches WHERE id = ${stored.matchId} FOR UPDATE
  `

  return match?.isArtReady !== true
}

// art is drawn up front for a match somebody uploaded, or one whose art was asked for before. most replay api parses
// are never watched, so theirs waits until somebody asks
async function isArtWanted(transaction: TransactionSql, matchId: string, isUploaded: boolean): Promise<boolean> {
  if (isUploaded) {
    return true
  }

  // an upload of a match that gave up its line was settled before this parse
  const [match] = await transaction`
    SELECT 1 FROM replays.matches AS match
    WHERE id = ${matchId}
      AND (art_state <> 'none' OR EXISTS (SELECT 1 FROM replays.match_uploads WHERE match_id = match.id))
  `

  return match !== undefined
}

async function markCompleted(transaction: TransactionSql, jobId: string): Promise<void> {
  await transaction`
    UPDATE replays.jobs SET status = 'completed', lease_token = NULL, lease_expires_at = NULL, updated_at = clock_timestamp()
    WHERE id = ${jobId}
  `
}

async function writeMatch(
  transaction: TransactionSql,
  stored: { matchId: string; timelineKey: string; isKeptLonger: boolean },
  job: LiveJob,
  line: PlayedLine,
): Promise<void> {
  const { matchId, timelineKey: key, isKeptLonger } = stored
  const match = line.match
  const reliability = line.reliability

  await transaction`
    INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name, queue,
      is_ranked, is_custom, has_teams, has_team_damage, stocks, duration_ms, is_reliable, failed_checks, unchecked,
      timeline_key, has_timeline)
    VALUES (${matchId}, ${job.digest}, ${candidateKey(line)}, ${line.patch}, ${line.format}, ${job.build},
      ${match.mapId}, ${match.mapName}, ${match.modeName}, ${match.queue}, ${match.isRanked}, ${match.isCustom},
      ${match.hasTeams}, ${match.hasTeamDamage}, ${match.stocks}, ${match.durationMs}, ${reliability.isReliable},
      ${JSON.stringify(reliability.failedChecks)}::text::jsonb, ${JSON.stringify(reliability.unchecked)}::text::jsonb,
      ${key}, ${line.hasTimeline})
    ON CONFLICT (digest) DO UPDATE SET candidate_key = excluded.candidate_key, patch = excluded.patch,
      format = excluded.format, build = excluded.build, map_id = excluded.map_id, map_name = excluded.map_name,
      mode_name = excluded.mode_name, queue = excluded.queue, is_ranked = excluded.is_ranked,
      is_custom = excluded.is_custom, has_teams = excluded.has_teams, has_team_damage = excluded.has_team_damage,
      stocks = excluded.stocks, duration_ms = excluded.duration_ms, is_reliable = excluded.is_reliable,
      failed_checks = excluded.failed_checks, unchecked = excluded.unchecked, timeline_key = excluded.timeline_key,
      has_timeline = excluded.has_timeline, insights_key = NULL, best_string_tried_at = NULL,
      kept_until = CASE WHEN ${isKeptLonger}::boolean THEN greatest(replays.matches.kept_until, excluded.kept_until)
        ELSE replays.matches.kept_until END
  `

  const bestStrings = await takeOutPlayers(transaction, matchId)

  for (const player of line.players) {
    await transaction`
      INSERT INTO replays.match_players (match_id, slot, brawlhalla_id, name, team, legend_id, legend_name,
        skin_id, damage_dealt, damage_taken, kos, deaths, suicides, team_kos, clashes, dodges, air_dodges, jumps,
        air_jumps, dashes, dash_jumps, time_in_air_ms, time_on_ground_ms, time_on_wall_ms, score,
        starting_stocks, weapons, best_string)
      VALUES (${matchId}, ${player.slot}, ${player.brawlhallaId}, ${player.name.slice(0, 64)}, ${player.team},
        ${player.legendId}, ${player.legendName.slice(0, 64)}, ${player.skinId}, ${player.damageDealt},
        ${player.damageTaken}, ${player.kos}, ${player.deaths}, ${player.suicides}, ${player.teamKos},
        ${player.clashes}, ${player.dodges}, ${player.airDodges}, ${player.jumps}, ${player.airJumps},
        ${player.dashes}, ${player.dashJumps}, ${player.timeInAirMs}, ${player.timeOnGroundMs},
        ${player.timeOnWallMs}, ${player.score}, ${player.startingStocks},
        ${JSON.stringify(player.weapons)}::text::jsonb, ${bestStrings.get(player.slot) ?? null}::text::jsonb)
    `
  }

  await noteListQueues(transaction, [matchId])
}

// the players of an earlier parse, by slot, with the best string each keeps until the new line's is worked out. as
// text, which tells json's own null from one never worked out
async function takeOutPlayers(transaction: TransactionSql, matchId: string): Promise<Map<number, string | null>> {
  const players = await transaction<Array<{ slot: number; bestString: string | null }>>`
    DELETE FROM replays.match_players WHERE match_id = ${matchId} RETURNING slot, best_string::text AS "bestString"
  `

  return new Map(players.map((player) => [player.slot, player.bestString]))
}

async function findLiveJob(sql: Sql, jobId: string, leaseToken: string): Promise<LiveJob | 'not-found' | 'lease-lost'> {
  const [job] = await sql<Array<LiveJob & { live: boolean }>>`
    SELECT id, digest, kind, build, attempts,
      (status = 'processing' AND lease_token = ${leaseToken} AND lease_expires_at > clock_timestamp()) AS live
    FROM replays.jobs WHERE id = ${jobId}
  `

  if (!job) {
    return 'not-found'
  }

  if (!job.live) {
    return 'lease-lost'
  }

  return job
}

// only worker-error is retried, and only while attempts are left
export async function failJob(
  deps: ReplaysDeps,
  input: { jobId: string; leaseToken: string; code: JobFailureCode; message: string },
): Promise<boolean> {
  const job = await findLiveJob(deps.database.sql, input.jobId, input.leaseToken)

  if (job === 'not-found' || job === 'lease-lost') {
    return false
  }

  const leased = { ...job, leaseToken: input.leaseToken }
  const isFinal = input.code !== 'worker-error' || job.attempts >= MAX_ATTEMPTS

  if (!isFinal) {
    return giveBack(deps.database.sql, leased)
  }

  const failure = { code: input.code, message: input.message.slice(0, 500) }

  return failJobAndUploads(deps.database.sql, leased, failure, { isLeaseLive: true })
}

type FailingJob = Pick<LeasedJob, 'id' | 'digest' | 'leaseToken'>

// whether the lease must still run, or must have run out (a job out of attempts)
type LeaseFence = { isLeaseLive: boolean }

// the lease is checked in the update itself: a check before it could pass just before another claim took the job
// over, and the old attempt would then end the new one. returns whether this attempt still held the job
async function giveBack(sql: Sql, job: FailingJob): Promise<boolean> {
  const retried = await sql`
    UPDATE replays.jobs SET status = 'pending', lease_token = NULL, lease_expires_at = NULL, updated_at = clock_timestamp()
    WHERE id = ${job.id} AND status = 'processing' AND lease_token = ${job.leaseToken}
      AND lease_expires_at > clock_timestamp()
  `

  return retried.count === 1
}

// one transaction, so an upload never waits on a job that has failed. locks the job and then its file, the order
// keepLine takes them in: an upload of the same file arriving now is either rejected here or queues a new job
async function failJobAndUploads(sql: Sql, job: FailingJob, failure: JobFailure, fence: LeaseFence): Promise<boolean> {
  return sql.begin(async (transaction) => {
    await transaction`SELECT 1 FROM replays.jobs WHERE id = ${job.id} FOR UPDATE`
    await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${job.digest} FOR UPDATE`

    return endWithFailure(transaction, job, failure, fence)
  })
}

// inside the transaction of a caller that holds the job's and the file's row. fenced by the lease like giveBack
async function endWithFailure(
  transaction: TransactionSql,
  job: FailingJob,
  failure: JobFailure,
  fence: LeaseFence,
): Promise<boolean> {
  const failed = await transaction`
    UPDATE replays.jobs SET status = 'failed', lease_token = NULL, lease_expires_at = NULL, updated_at = clock_timestamp(),
      failure = ${JSON.stringify(failure)}::text::jsonb
    WHERE id = ${job.id} AND status = 'processing' AND lease_token = ${job.leaseToken}
      AND (lease_expires_at > clock_timestamp()) = ${fence.isLeaseLive}
  `

  if (failed.count !== 1) {
    return false
  }

  await rejectWaitingUploads(transaction, job.digest, failure.code)

  return true
}

export async function renewLease(deps: ReplaysDeps, jobId: string, leaseToken: string): Promise<boolean> {
  const renewed = await deps.database.sql`
    UPDATE replays.jobs SET lease_expires_at = clock_timestamp() + ${LEASE_SECONDS} * interval '1 second',
      updated_at = clock_timestamp()
    WHERE id = ${jobId} AND status = 'processing' AND lease_token = ${leaseToken}
      AND lease_expires_at > clock_timestamp()
  `

  return renewed.count === 1
}

// for a worker shutting down; not an attempt
export async function releaseJob(deps: ReplaysDeps, jobId: string, leaseToken: string): Promise<boolean> {
  const released = await deps.database.sql`
    UPDATE replays.jobs SET status = 'pending', lease_token = NULL, lease_expires_at = NULL,
      attempts = greatest(attempts - 1, 0), updated_at = clock_timestamp()
    WHERE id = ${jobId} AND status = 'processing' AND lease_token = ${leaseToken}
      AND lease_expires_at > clock_timestamp()
  `

  return released.count === 1
}

export type ReplayJobs = {
  claim(report: WorkerReport): Promise<ClaimedJob | null>
  complete(input: { jobId: string; leaseToken: string; line: string }): Promise<CompleteOutcome>
  fail(input: { jobId: string; leaseToken: string; code: JobFailureCode; message: string }): Promise<boolean>
  renew(jobId: string, leaseToken: string): Promise<boolean>
  release(jobId: string, leaseToken: string): Promise<boolean>
  art: ReplayArtJobs
}

export function createReplayJobs(deps: ReplaysDeps & PatchReleaseDeps): ReplayJobs {
  return {
    claim: (report) => {
      startMatchListUpkeep(deps)
      startMatchExpiry(deps)
      startPatchReleaseUpkeep(deps)

      return claimJob(deps, report)
    },
    complete: (input) => completeJob(deps, input),
    fail: (input) => failJob(deps, input),
    renew: (jobId, leaseToken) => renewLease(deps, jobId, leaseToken),
    release: (jobId, leaseToken) => releaseJob(deps, jobId, leaseToken),
    art: createReplayArtJobs(deps),
  }
}

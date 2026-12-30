import type { Sql, TransactionSql } from '@brawltome/foundation'
import { queueUploadedArt } from './art-queue'
import { MAX_PENDING_PER_ACCOUNT, MAX_UPLOADS_PER_DAY } from './domain/limits'
import { believedPlayedAt } from './domain/played-time'
import type { ReplayRejection } from './domain/rejection'
import { storedRejection } from './domain/rejection'
import { raiseWaitingJob } from './job-priority'
import { noteTimeSentAgain } from './match-times'
import { isFilePrivate, lockReplayFile } from './match-visibility'
import type { ReplaysDeps } from './model'
import { owningUploads, readUploaderPlayers, settleUploads, waitingUploads } from './ownership'
import type { ReplayFile, UploadFile } from './replay-files'
import { readReplayFile, storeReplayFile, trackReplayFile } from './replay-files'

export type { UploadFile } from './replay-files'

type NamedFile = ReplayFile & { name: string; playedAt: Date | null }

export type UploadRejectionCode = 'too-large' | 'not-a-replay' | 'too-many-pending' | 'daily-limit' | 'not-your-match'

export type UploadOutcome = {
  uploadId: string | null
  fileName: string
  status: 'queued' | 'done' | 'rejected'
  matchId: string | null
  rejection: ReplayRejection | null
}

type UploadInput = {
  accountId: string
  isOperator: boolean
  files: UploadFile[]
  // when each file was last changed on the uploader's computer, in the order of the files
  lastModifiedMs?: number[]
  // the windows app sent them by itself
  byApp?: boolean
}

// stores each file once and queues one parse job per distinct file; one outcome per file, in order
export async function uploadReplays(deps: ReplaysDeps, input: UploadInput): Promise<UploadOutcome[]> {
  const outcomes: UploadOutcome[] = []

  // one at a time, so each file's limit check sees the files before it
  for (const [index, file] of input.files.entries()) {
    const playedAt = believedPlayedAt(input.lastModifiedMs?.[index], new Date())

    outcomes.push(await uploadOne(deps, input, file, playedAt))
  }

  return outcomes
}

async function uploadOne(
  deps: ReplaysDeps,
  input: UploadInput,
  upload: UploadFile,
  playedAt: Date | null,
): Promise<UploadOutcome> {
  const read = await readReplayFile(upload)

  if ('rejection' in read) {
    return rejected(upload.name, read.rejection)
  }

  const file: NamedFile = { ...read.file, name: upload.name, playedAt }
  const { digest } = file
  const existing = await findUpload(deps.database.sql, input.accountId, digest)

  if (existing && !isWorthAnotherTry(existing)) {
    await noteEarlierTime(deps, existing, playedAt)

    return { ...existing, fileName: file.name }
  }

  // checked here too, so a refused file never reaches the bucket; recordUpload checks again under the lock
  const limit = await checkLimits(deps.database.sql, input)

  if (limit) {
    return rejected(file.name, limit)
  }

  await storeReplayFile(deps, file)

  const recordLimit = await recordUpload(deps, input, file)

  if (recordLimit) {
    return rejected(file.name, recordLimit)
  }

  await joinExistingMatch(deps, digest)

  const recorded = await findUpload(deps.database.sql, input.accountId, digest)

  if (!recorded) {
    throw new Error(`upload replay ${digest} for account ${input.accountId}: the recorded upload is gone`)
  }

  return { ...recorded, fileName: file.name }
}

// the worker may play the file's patch by now, or be well again, and a private match may be public by now. any other
// refusal would come out the same
const passingRefusals: ReadonlySet<ReplayRejection | null> = new Set([
  'patch-not-supported',
  'worker-error',
  'not-your-match',
])

function isWorthAnotherTry({ status, rejection }: Pick<UploadOutcome, 'status' | 'rejection'>): boolean {
  return status === 'rejected' && passingRefusals.has(rejection)
}

// a file sent again may be the first to say when it was played, or the original of a copy sent before. the match is
// locked before its upload, the order a re-parse takes them in
async function noteEarlierTime(
  deps: ReplaysDeps,
  { uploadId, matchId }: Pick<UploadOutcome, 'uploadId' | 'matchId'>,
  playedAt: Date | null,
): Promise<void> {
  if (!uploadId || !playedAt) {
    return
  }

  if (!matchId) {
    await deps.database.sql`
      UPDATE replays.uploads SET played_at = least(played_at, ${playedAt}::timestamptz) WHERE id = ${uploadId}
    `

    return
  }

  await deps.database.sql.begin(async (transaction) => {
    await transaction`SELECT 1 FROM replays.matches WHERE id = ${matchId} FOR UPDATE`
    await noteTimeSentAgain(transaction, { matchId, uploadId, playedAt })
  })
}

// a file that was already parsed needs no job: its new uploader joins the match
async function joinExistingMatch(deps: ReplaysDeps, digest: string): Promise<void> {
  const [match] = await deps.database.sql<
    Array<{ id: string }>
  >`SELECT id FROM replays.matches WHERE digest = ${digest}`

  if (!match) {
    return
  }

  const players = await deps.database.sql<Array<{ brawlhallaId: number }>>`
    SELECT brawlhalla_id AS "brawlhallaId" FROM replays.match_players WHERE match_id = ${match.id}
  `

  const playerIds = players.map((player) => Number(player.brawlhallaId))
  const uploaderPlayers = await readUploaderPlayers(deps, await waitingUploads(deps.database.sql, digest))

  const owners = await deps.database.sql.begin(async (transaction) => {
    // so a site that makes the match private or public at the same time comes before this or after it
    await lockReplayFile(transaction, digest)

    const isPrivate = await isFilePrivate(transaction, digest)
    // one recorded since its uploader was looked up is left to its own request
    const uploads = (await waitingUploads(transaction, digest)).filter(({ id }) => uploaderPlayers.has(id))
    const allowed = owningUploads(uploads, uploaderPlayers, { playerIds, isPrivate })

    await settleUploads(transaction, uploads, allowed, match.id)

    return allowed
  })

  // a match the replay api brought in has no art until somebody asks, and an uploaded one gets it up front
  if (owners.size > 0) {
    await queueUploadedArt(deps, match.id)
  }
}

function rejected(fileName: string, rejection: UploadRejectionCode): UploadOutcome {
  return { uploadId: null, fileName, status: 'rejected', matchId: null, rejection }
}

async function findUpload(
  sql: Sql | TransactionSql,
  accountId: string,
  digest: string,
): Promise<Omit<UploadOutcome, 'fileName'> | null> {
  const [row] = await sql<
    Array<{ id: string; status: UploadOutcome['status']; matchId: string | null; code: string | null }>
  >`
    SELECT upload.id, upload.status, link.match_id AS "matchId", upload.rejection->>'code' AS code
    FROM replays.uploads AS upload
    LEFT JOIN replays.match_uploads AS link ON link.upload_id = upload.id
    WHERE upload.account_id = ${accountId} AND upload.digest = ${digest}
  `

  if (!row) {
    return null
  }

  return {
    uploadId: row.id,
    status: row.status,
    matchId: row.matchId,
    rejection: storedRejection(row.code),
  }
}

// a file sent again after a refusal keeps its upload, so today's are counted by the parses they started. an operator
// may send any number a day, but like everyone only so many at once, so other players' files don't wait behind them
async function checkLimits(
  sql: Sql | TransactionSql,
  { accountId, isOperator }: Pick<UploadInput, 'accountId' | 'isOperator'>,
): Promise<UploadRejectionCode | null> {
  const [counts] = await sql<Array<{ pending: number; today: number }>>`
    SELECT
      (SELECT count(*)::int FROM replays.uploads AS upload
        WHERE upload.account_id = ${accountId} AND upload.status = 'queued') AS pending,
      (SELECT count(*)::int FROM replays.uploads AS upload
        LEFT JOIN replays.jobs AS job
          ON job.digest = upload.digest AND job.kind = 'parse' AND job.created_at >= day.start
        WHERE upload.account_id = ${accountId} AND upload.created_at >= day.start) AS today
    FROM (SELECT date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS start) AS day
  `

  if ((counts?.pending ?? 0) >= MAX_PENDING_PER_ACCOUNT) {
    return 'too-many-pending'
  }

  if (!isOperator && (counts?.today ?? 0) >= MAX_UPLOADS_PER_DAY) {
    return 'daily-limit'
  }

  return null
}

// one account's uploads are recorded one at a time, so two requests at once can't both pass the limits or both
// insert the same file; a file already recorded by the other request is simply kept
async function recordUpload(
  deps: ReplaysDeps,
  input: UploadInput,
  file: NamedFile,
): Promise<UploadRejectionCode | null> {
  const { digest } = file

  return deps.database.sql.begin(async (transaction) => {
    await transaction`SELECT pg_advisory_xact_lock(hashtextextended(${`replay-uploads:${input.accountId}`}, 0))`

    const existing = await findUpload(transaction, input.accountId, digest)

    if (existing && !isWorthAnotherTry(existing)) {
      return null
    }

    const limit = await checkLimits(transaction, input)

    if (limit) {
      return limit
    }

    await trackReplayFile(deps.objectStore, transaction, file)

    await transaction`
      INSERT INTO replays.uploads (account_id, digest, byte_size, file_name, by_operator, by_app, played_at)
      VALUES (${input.accountId}, ${digest}, ${file.bytes.byteLength}, ${file.name.slice(0, 255)}, ${input.isOperator},
        ${input.byApp ?? false}, ${file.playedAt})
      ON CONFLICT (account_id, digest) DO UPDATE SET status = 'queued', rejection = NULL,
        created_at = clock_timestamp(),
        played_at = least(replays.uploads.played_at, excluded.played_at)
    `

    // a file whose match has its line, or that has an active job, doesn't need another parse
    await transaction`
      INSERT INTO replays.jobs (digest, kind)
      SELECT ${digest}, 'parse'
      WHERE NOT EXISTS (SELECT 1 FROM replays.matches WHERE digest = ${digest} AND timeline_key IS NOT NULL)
      ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
    `

    await raiseWaitingJob(transaction, digest)

    return null
  })
}

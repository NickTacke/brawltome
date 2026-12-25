import { lockApiClient } from '@brawltome/api-keys'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { Database, Sql, TransactionSql } from '@brawltome/foundation'
import { MAX_PENDING_PARSES, PUBLIC_DAILY_PARSE_TOTAL } from '../../domain/client-limits'
import type { ObjectStore } from '../../domain/object-store'
import { listPendingExtracts, queueExtract, readExtract } from '../../extracts'
import { reviveMatch } from '../../match-expiry'
import type { FileRejection, ReplayFile } from '../../replay-files'
import { readReplayFile, storeReplayFile, trackReplayFile } from '../../replay-files'
import type { UploadFile } from '../../upload'
import type { ReplayClient } from './limits'
import type { Parse } from './parses'
import { countPublicParsesToday, isSentToday, readParseCounts, recordParse } from './parses'
import { settleFilePrivacy } from './visibility'

export type SubmitRefusal =
  | 'file-too-large'
  | 'not-a-replay'
  | 'daily-limit'
  | 'public-daily-limit'
  | 'too-many-pending'

export type SubmitOutcome = { parse: Parse } | { refusal: SubmitRefusal }

type SubmitDeps = { database: Database; objectStore: ObjectStore }

const fileRefusals: Record<FileRejection, SubmitRefusal> = {
  'too-large': 'file-too-large',
  'not-a-replay': 'not-a-replay',
}

// records the parse and queues the file, unless the file or the client's limits say no. without a visibility the file
// keeps the one it was sent with before, and a new one is public
export async function submitParse(
  deps: SubmitDeps,
  client: ReplayClient,
  upload: UploadFile,
  visibility?: ReplayVisibility,
): Promise<SubmitOutcome> {
  const read = await readReplayFile(upload)

  if ('rejection' in read) {
    return { refusal: fileRefusals[read.rejection] }
  }

  const { file } = read
  // checked here too, so a refused file never reaches the bucket; checked again under the client's lock
  const earlyRefusal = await checkLimits(deps.database.sql, client, file.digest)

  if (earlyRefusal) {
    return { refusal: earlyRefusal }
  }

  await storeReplayFile(deps, file)

  return deps.database.sql.begin(async (transaction): Promise<SubmitOutcome> => {
    await lockApiClient(transaction, client)

    const refusal = await checkLimits(transaction, client, file.digest)

    if (refusal) {
      // the file is in the bucket already; its row lets the cleanup delete it
      await trackReplayFile(deps.objectStore, transaction, file)

      return { refusal }
    }

    return { parse: await takeFile(deps, transaction, client, file, visibility) }
  })
}

async function takeFile(
  deps: SubmitDeps,
  transaction: TransactionSql,
  client: ReplayClient,
  file: ReplayFile,
  visibility?: ReplayVisibility,
): Promise<Parse> {
  const isRetryLater = client.isPublic && (await hasFailedToday(transaction, client.id, file.digest))
  const parse = await recordParse(transaction, client.id, file.digest, visibility)

  if (isRetryLater) {
    await trackReplayFile(deps.objectStore, transaction, file)
  } else {
    await queueExtract(deps.objectStore, transaction, file, { isLowPriority: client.isPublic })
  }

  // last, since only now the file is sure to have its row
  await settleFilePrivacy(transaction, file.digest)

  return parse
}

// a client reads a parse whose match gave up its line, so its file is played again. that counts as a file sent today,
// and past the client's limits the parse stays expired
export async function reviveParse(database: Database, client: ReplayClient, digest: string): Promise<void> {
  await database.sql.begin(async (transaction) => {
    await lockApiClient(transaction, client)

    if (await checkLimits(transaction, client, digest)) {
      return
    }

    const isRevived = await reviveMatch(transaction, digest, { isLowPriority: client.isPublic })

    if (isRevived) {
      await recordParse(transaction, client.id, digest)
    }
  })
}

async function checkLimits(
  sql: Sql | TransactionSql,
  client: ReplayClient,
  digest: string,
): Promise<'daily-limit' | 'public-daily-limit' | 'too-many-pending' | null> {
  const counts = await readParseCounts(sql, client.id, digest)

  if (counts.sentToday >= client.dailyParseLimit) {
    return 'daily-limit'
  }

  if (client.isPublic && (await isPublicTotalUsedUp(sql, client.id, digest))) {
    return 'public-daily-limit'
  }

  const pending = await listPendingExtracts(sql, counts.recentDigests)

  if (pending.length < MAX_PENDING_PARSES) {
    return null
  }

  // a file parsed already adds no work, so it is taken even at the cap
  const state = await readExtract(sql, digest)

  if (state.status === 'done') {
    return null
  }

  return 'too-many-pending'
}

// a file this client sent earlier today is counted already, so it is taken at the limit too. clients are locked one by
// one, so files sent at the same moment can go a few over
async function isPublicTotalUsedUp(sql: Sql | TransactionSql, clientId: string, digest: string): Promise<boolean> {
  if ((await countPublicParsesToday(sql)) < PUBLIC_DAILY_PARSE_TOTAL) {
    return false
  }

  return !(await isSentToday(sql, clientId, digest))
}

// a file that doesn't parse counts once a day however often it is sent, so a public client gets one try a day for it
async function hasFailedToday(sql: Sql | TransactionSql, clientId: string, digest: string): Promise<boolean> {
  if (!(await isSentToday(sql, clientId, digest))) {
    return false
  }

  const state = await readExtract(sql, digest)

  return state.status === 'failed'
}

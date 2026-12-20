import type { Database, ObjectStore, Sql, TransactionSql } from '@brawltome/foundation'
import type { FileRejection, UploadFile } from '@brawltome/replays'
import {
  listPendingExtracts,
  queueExtract,
  readExtract,
  readReplayFile,
  storeReplayFile,
  trackReplayFile,
} from '@brawltome/replays'
import type { ApiClient } from './clients'
import { MAX_PENDING_PARSES } from './limits'
import { lockClient, readParseCounts, recordParse } from './parses'

export type SubmitRefusal = 'file-too-large' | 'not-a-replay' | 'daily-limit' | 'too-many-pending'

export type SubmitOutcome = { parseId: string; digest: string } | { refusal: SubmitRefusal }

type SubmitDeps = { database: Database; objectStore: ObjectStore }

const fileRefusals: Record<FileRejection, SubmitRefusal> = {
  'too-large': 'file-too-large',
  'not-a-replay': 'not-a-replay',
}

/** Takes one file from a client: records its parse and queues the file, unless the file or the client's limits say no. */
export async function submitParse(deps: SubmitDeps, client: ApiClient, upload: UploadFile): Promise<SubmitOutcome> {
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
    await lockClient(transaction, client.id)

    const refusal = await checkLimits(transaction, client, file.digest)

    if (refusal) {
      // the file is in the bucket already; its row lets the cleanup delete it
      await trackReplayFile(deps.objectStore, transaction, file)

      return { refusal }
    }

    const parseId = await recordParse(transaction, client.id, file.digest)

    await queueExtract(deps.objectStore, transaction, file)

    return { parseId, digest: file.digest }
  })
}

async function checkLimits(
  sql: Sql | TransactionSql,
  client: ApiClient,
  digest: string,
): Promise<'daily-limit' | 'too-many-pending' | null> {
  const counts = await readParseCounts(sql, client.id, digest)

  if (counts.sentToday >= client.dailyParseLimit) {
    return 'daily-limit'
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

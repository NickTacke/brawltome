import type { Sql, TransactionSql } from '@brawltome/foundation'
import { settleMatchTime } from './match-times'
import type { ReplaysDeps } from './model'

export type WaitingUpload = { id: string; accountId: string; byOperator: boolean }

export async function waitingUploads(sql: Sql | TransactionSql, digest: string): Promise<WaitingUpload[]> {
  return sql<WaitingUpload[]>`
    SELECT id, account_id AS "accountId", by_operator AS "byOperator"
    FROM replays.uploads WHERE digest = ${digest} AND status = 'queued'
  `
}

type SentFile = { playerIds: readonly number[]; isPrivate: boolean }

// anyone may upload any match, as most players have more than one account. one that another site keeps private takes one
// of its players, or an operator. replays from before patch 10.09 only name their players, so there nobody can be told
// apart from one
export async function owningUploads(
  deps: Pick<ReplaysDeps, 'accounts'>,
  uploads: WaitingUpload[],
  { playerIds, isPrivate }: SentFile,
): Promise<Set<string>> {
  if (!isPrivate || playerIds.every((id) => id === 0)) {
    return new Set(uploads.map((upload) => upload.id))
  }

  const owners = new Set<string>()

  for (const upload of uploads) {
    if (upload.byOperator) {
      owners.add(upload.id)
      continue
    }

    const { primaryPlayer } = await deps.accounts.getPrimaryPlayerVerificationState(upload.accountId)

    if (primaryPlayer && playerIds.includes(primaryPlayer.brawlhallaId)) {
      owners.add(upload.id)
    }
  }

  return owners
}

// all inside the caller's transaction. the match is locked before its uploads, the order a re-parse takes them in, so
// neither waits on the other
export async function settleUploads(
  transaction: TransactionSql,
  uploads: WaitingUpload[],
  owners: Set<string>,
  matchId: string,
): Promise<void> {
  await transaction`SELECT 1 FROM replays.matches WHERE id = ${matchId} FOR UPDATE`

  for (const upload of uploads) {
    if (owners.has(upload.id)) {
      await transaction`INSERT INTO replays.match_uploads (match_id, upload_id) VALUES (${matchId}, ${upload.id}) ON CONFLICT DO NOTHING`
      await transaction`UPDATE replays.uploads SET status = 'done' WHERE id = ${upload.id}`
      continue
    }

    await transaction`
      UPDATE replays.uploads SET status = 'rejected', rejection = ${JSON.stringify({ code: 'not-your-match' })}::text::jsonb
      WHERE id = ${upload.id}
    `
  }

  await settleMatchTime(transaction, matchId)
}

export async function rejectWaitingUploads(sql: Sql | TransactionSql, digest: string, code: string): Promise<void> {
  await sql`
    UPDATE replays.uploads SET status = 'rejected', rejection = ${JSON.stringify({ code })}::text::jsonb
    WHERE digest = ${digest} AND status = 'queued'
  `
}

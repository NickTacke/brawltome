import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ReplaysDeps } from './model'
import { DAYS_BEFORE_FIRST_REPORT } from './played-time'

export type WaitingUpload = { id: string; accountId: string; byOperator: boolean }

export async function waitingUploads(sql: Sql | TransactionSql, digest: string): Promise<WaitingUpload[]> {
  return sql<WaitingUpload[]>`
    SELECT id, account_id AS "accountId", by_operator AS "byOperator"
    FROM replays.uploads WHERE digest = ${digest} AND status = 'queued'
  `
}

// operators' uploads own any match
export async function owningUploads(
  deps: Pick<ReplaysDeps, 'accounts'>,
  uploads: WaitingUpload[],
  playerIds: readonly number[],
): Promise<Set<string>> {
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

// all inside the caller's transaction. the match is updated before its uploads, the order a re-parse takes them in, so
// neither waits on the other
export async function settleUploads(
  transaction: TransactionSql,
  uploads: WaitingUpload[],
  owners: Set<string>,
  matchId: string,
): Promise<void> {
  await notePlayedAt(transaction, owners, matchId)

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
}

// the earliest time any of the match's uploads says, as a copied or downloaded file only ever has a later one; times
// from before the match's patch don't count
export async function notePlayedAt(transaction: TransactionSql, owners: Set<string>, matchId: string): Promise<void> {
  await transaction`
    UPDATE replays.matches AS match SET played_at = least(match.played_at, owned.played_at)
    FROM (
      SELECT min(upload.played_at) AS played_at
      FROM replays.uploads AS upload
      JOIN replays.matches AS played ON played.id = ${matchId}
      JOIN replays.worker_reports AS report ON report.patch = played.patch
      WHERE upload.id = ANY(${[...owners]}::uuid[])
        AND upload.played_at >= report.first_reported_at - ${DAYS_BEFORE_FIRST_REPORT} * interval '1 day'
    ) AS owned
    WHERE match.id = ${matchId} AND owned.played_at IS NOT NULL
  `
}

export async function rejectWaitingUploads(sql: Sql | TransactionSql, digest: string, code: string): Promise<void> {
  await sql`
    UPDATE replays.uploads SET status = 'rejected', rejection = ${JSON.stringify({ code })}::text::jsonb
    WHERE digest = ${digest} AND status = 'queued'
  `
}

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

// the linked player of whoever sent an upload, by its id. null without one
export type UploaderPlayers = ReadonlyMap<string, number | null>

// asks the accounts module, which takes a connection of its own. an api request that holds a file's lock must not wait
// for one: the requests that wait for the lock may hold them all
export async function readUploaderPlayers(
  deps: Pick<ReplaysDeps, 'accounts'>,
  uploads: WaitingUpload[],
): Promise<UploaderPlayers> {
  const players = new Map<string, number | null>()

  for (const upload of uploads) {
    // an operator may show any match, so theirs doesn't matter
    if (upload.byOperator) {
      players.set(upload.id, null)
      continue
    }

    const { primaryPlayer } = await deps.accounts.getPrimaryPlayerVerificationState(upload.accountId)

    players.set(upload.id, primaryPlayer?.brawlhallaId ?? null)
  }

  return players
}

type SentFile = { playerIds: readonly number[]; isPrivate: boolean }

// replays from before patch 10.09 only name their players, so nobody can be told apart from one of them
export function isOpenToAnyone({ playerIds, isPrivate }: SentFile): boolean {
  return !isPrivate || playerIds.every((id) => id === 0)
}

// anyone may upload any match, as most players have more than one account. one that another site keeps private takes one
// of its players, or an operator
export function owningUploads(uploads: WaitingUpload[], players: UploaderPlayers, file: SentFile): Set<string> {
  const isAllowed = ({ id, byOperator }: WaitingUpload) => {
    const player = players.get(id) ?? null

    return byOperator || isOpenToAnyone(file) || (player !== null && file.playerIds.includes(player))
  }

  return new Set(uploads.filter(isAllowed).map((upload) => upload.id))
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

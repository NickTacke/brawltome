import type { ReplayVisibility } from '@brawltome/contracts'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import { PENDING_WINDOW_DAYS } from '../../domain/client-limits'
import { countFileToday } from './usage'

// the files each client sent. a file sent twice is one parse; where its parse stands is the file's to say, by digest. the
// time is always now(), which stands still in a transaction, so one around midnight counts and records the same day

export type ParseCounts = { sentToday: number; recentDigests: string[] }

// the client's other files sent today (UTC) and in the pending window. this file is left out, so sending it again
// costs nothing
export async function readParseCounts(
  sql: Sql | TransactionSql,
  clientId: string,
  digest: string,
): Promise<ParseCounts> {
  const recent = await sql<Array<{ digest: string; isToday: boolean }>>`
    SELECT digest,
      requested_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS "isToday"
    FROM replays.client_parses
    WHERE client_id = ${clientId} AND digest <> ${digest}
      AND requested_at > now() - make_interval(days => ${PENDING_WINDOW_DAYS})
  `

  const sentToday = recent.filter((parse) => parse.isToday).length

  return { sentToday, recentDigests: recent.map((parse) => parse.digest) }
}

export async function isSentToday(sql: Sql | TransactionSql, clientId: string, digest: string): Promise<boolean> {
  const [parse] = await sql`
    SELECT 1 FROM replays.client_parses
    WHERE client_id = ${clientId} AND digest = ${digest}
      AND requested_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
  `

  return parse !== undefined
}

// the files every public client sent today (UTC)
export async function countPublicParsesToday(sql: Sql | TransactionSql): Promise<number> {
  const [row] = await sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM replays.client_parses AS parse
    LEFT JOIN replays.client_limits AS limits USING (client_id)
    WHERE coalesce(limits.is_public, true)
      AND parse.requested_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
  `

  return row?.count ?? 0
}

export type Parse = { id: string; digest: string; visibility: ReplayVisibility }

// under the client's lock. a file sent before keeps its parse id, and its visibility unless the client names one now
export async function recordParse(
  transaction: TransactionSql,
  clientId: string,
  digest: string,
  visibility: ReplayVisibility | null = null,
): Promise<Parse> {
  if (!(await isSentToday(transaction, clientId, digest))) {
    await countFileToday(transaction, clientId)
  }

  const [parse] = await transaction<Parse[]>`
    INSERT INTO replays.client_parses AS parse (client_id, digest, visibility, requested_at)
    VALUES (${clientId}, ${digest}, coalesce(${visibility}, 'public'), now())
    ON CONFLICT (client_id, digest) DO UPDATE SET requested_at = EXCLUDED.requested_at,
      visibility = coalesce(${visibility}, parse.visibility)
    RETURNING id, digest, visibility
  `

  if (!parse) {
    throw new Error(`record the parse of ${digest} for client ${clientId}: no row came back`)
  }

  return parse
}

// null when the client has no parse with this id
export async function findParse(sql: Sql, clientId: string, parseId: string): Promise<Parse | null> {
  const [parse] = await sql<Parse[]>`
    SELECT id, digest, visibility FROM replays.client_parses WHERE id = ${parseId} AND client_id = ${clientId}
  `

  return parse ?? null
}

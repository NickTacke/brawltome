import type { ReplayVisibility } from '@brawltome/contracts'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import { PENDING_WINDOW_DAYS } from './limits'

// the files each client sent. a file sent twice is one parse; where its parse stands is replays' to say, by digest

export type ParseCounts = { sentToday: number; recentDigests: string[] }

export class KeyRevokedError extends Error {}

// held until the transaction ends, so a client's requests are counted and recorded one at a time. the key may have been
// revoked since the request came in, and a parse written now would be left behind when the site's next key takes over
export async function lockClient(transaction: TransactionSql, clientId: string): Promise<void> {
  const [client] = await transaction<Array<{ status: 'active' | 'revoked' }>>`
    SELECT status FROM replay_api.clients WHERE id = ${clientId} FOR UPDATE
  `

  if (client?.status !== 'active') {
    throw new KeyRevokedError(`lock replay-api client ${clientId}: its key was revoked`)
  }
}

// the client's other files sent today (UTC) and in the pending window. this file is left out, so sending it again
// costs nothing
export async function readParseCounts(
  sql: Sql | TransactionSql,
  clientId: string,
  digest: string,
): Promise<ParseCounts> {
  const recent = await sql<Array<{ digest: string; isToday: boolean }>>`
    SELECT digest,
      requested_at >= date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS "isToday"
    FROM replay_api.parses
    WHERE client_id = ${clientId} AND digest <> ${digest}
      AND requested_at > clock_timestamp() - make_interval(days => ${PENDING_WINDOW_DAYS})
  `

  const sentToday = recent.filter((parse) => parse.isToday).length

  return { sentToday, recentDigests: recent.map((parse) => parse.digest) }
}

export async function isSentToday(sql: Sql | TransactionSql, clientId: string, digest: string): Promise<boolean> {
  const [parse] = await sql`
    SELECT 1 FROM replay_api.parses
    WHERE client_id = ${clientId} AND digest = ${digest}
      AND requested_at >= date_trunc('day', statement_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
  `

  return parse !== undefined
}

// the files every public client sent today (UTC)
export async function countPublicParsesToday(sql: Sql | TransactionSql): Promise<number> {
  const [row] = await sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM replay_api.parses AS parse
    JOIN replay_api.clients AS client ON client.id = parse.client_id
    WHERE client.is_public
      AND parse.requested_at >= date_trunc('day', statement_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
  `

  return row?.count ?? 0
}

export type Parse = { id: string; digest: string; visibility: ReplayVisibility }

// a file sent before keeps its parse id, and its visibility unless the client names one now
export async function recordParse(
  transaction: TransactionSql,
  clientId: string,
  digest: string,
  visibility: ReplayVisibility | null = null,
): Promise<Parse> {
  const [parse] = await transaction<Parse[]>`
    INSERT INTO replay_api.parses AS parse (client_id, digest, visibility)
    VALUES (${clientId}, ${digest}, coalesce(${visibility}, 'public'))
    ON CONFLICT (client_id, digest) DO UPDATE SET requested_at = clock_timestamp(),
      visibility = coalesce(${visibility}, parse.visibility)
    RETURNING id, digest, visibility
  `

  if (!parse) {
    throw new Error(`record the parse of ${digest} for replay-api client ${clientId}: no row came back`)
  }

  return parse
}

// null when the client has no parse with this id
export async function findParse(sql: Sql, clientId: string, parseId: string): Promise<Parse | null> {
  const [parse] = await sql<Parse[]>`
    SELECT id, digest, visibility FROM replay_api.parses WHERE id = ${parseId} AND client_id = ${clientId}
  `

  return parse ?? null
}

import type { Sql, TransactionSql } from '@brawltome/foundation'
import { PENDING_WINDOW_DAYS } from './limits'

// the files each client sent. a file sent twice is one parse; where its parse stands is replays' to say, by digest

export type ParseCounts = { sentToday: number; recentDigests: string[] }

/** Holds the client's row until the transaction ends, so its requests are counted and recorded one at a time. */
export async function lockClient(transaction: TransactionSql, clientId: string): Promise<void> {
  await transaction`SELECT 1 FROM replay_api.clients WHERE id = ${clientId} FOR UPDATE`
}

/**
 * The client's other files sent today (UTC), and those sent in the pending window. This file is left out, so
 * sending it again costs nothing.
 */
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

/** Records that the client sent the file and returns the parse's id; a file sent before keeps its id. */
export async function recordParse(transaction: TransactionSql, clientId: string, digest: string): Promise<string> {
  const [parse] = await transaction<Array<{ id: string }>>`
    INSERT INTO replay_api.parses (client_id, digest) VALUES (${clientId}, ${digest})
    ON CONFLICT (client_id, digest) DO UPDATE SET requested_at = clock_timestamp()
    RETURNING id
  `

  if (!parse) {
    throw new Error(`record the parse of ${digest} for replay-api client ${clientId}: no row came back`)
  }

  return parse.id
}

/** The file of one of the client's parses; null when the client has no parse with this id. */
export async function findParseDigest(sql: Sql, clientId: string, parseId: string): Promise<string | null> {
  const [parse] = await sql<Array<{ digest: string }>>`
    SELECT digest FROM replay_api.parses WHERE id = ${parseId} AND client_id = ${clientId}
  `

  return parse?.digest ?? null
}

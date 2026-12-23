import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { KeyAuthentication } from '../domain/clients'
import { hashApiKey, parseApiKey } from '../domain/keys'

type KeyRow = {
  keyId: string
  clientId: string
  requestLimitPerWindow: number
  isRevoked: boolean
  isUseNoted: boolean
}

export async function authenticateKey(sql: Sql, rawKey: string | undefined): Promise<KeyAuthentication> {
  const key = parseApiKey(rawKey)

  if (!key) {
    return { status: 'unknown' }
  }

  const [row] = await sql<KeyRow[]>`
    SELECT key.id AS "keyId", client.id AS "clientId", client.request_limit_per_window AS "requestLimitPerWindow",
      key.revoked_at IS NOT NULL AS "isRevoked",
      coalesce(key.last_used_at > clock_timestamp() - interval '1 minute', false) AS "isUseNoted"
    FROM api_keys.keys AS key
    JOIN api_keys.clients AS client ON client.id = key.client_id
    WHERE key.key_hash = ${hashApiKey(key)}
  `

  if (!row) {
    return { status: 'unknown' }
  }

  if (row.isRevoked) {
    return { status: 'revoked' }
  }

  // once a minute is close enough to show, and a busy key doesn't write on every request
  if (!row.isUseNoted) {
    await sql`UPDATE api_keys.keys SET last_used_at = clock_timestamp() WHERE id = ${row.keyId}`
  }

  return { status: 'active', client: { id: row.clientId, requestLimitPerWindow: row.requestLimitPerWindow } }
}

// held until the transaction ends, so an area can count what a client used and record more of it one request at a time
export async function lockApiClient(transaction: TransactionSql, clientId: string): Promise<void> {
  const [client] = await transaction`SELECT id FROM api_keys.clients WHERE id = ${clientId} FOR UPDATE`

  if (!client) {
    throw new Error(`lock api client ${clientId}: its account was deleted`)
  }
}

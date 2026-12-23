import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ApiClient, KeyAuthentication } from '../domain/clients'
import { KeyRevokedError } from '../domain/clients'
import { hashApiKey, parseApiKey } from '../domain/keys'
import { lockClientRow } from './client-lock'

type KeyRow = ApiClient & { isRevoked: boolean; isUseNoted: boolean }

export async function authenticateKey(sql: Sql, rawKey: string | undefined): Promise<KeyAuthentication> {
  const key = parseApiKey(rawKey)

  if (!key) {
    return { status: 'unknown' }
  }

  const [row] = await sql<KeyRow[]>`
    SELECT key.id AS "keyId", client.id, client.request_limit_per_window AS "requestLimitPerWindow",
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

  const { id, keyId, requestLimitPerWindow } = row

  if (!row.isUseNoted) {
    await noteUse(sql, keyId)
  }

  return { status: 'active', client: { id, keyId, requestLimitPerWindow } }
}

// once a minute is close enough to show, and a busy key doesn't write on every request. asked again here, since of many
// requests at once only the first has to write
async function noteUse(sql: Sql, keyId: string): Promise<void> {
  await sql`
    UPDATE api_keys.keys SET last_used_at = clock_timestamp()
    WHERE id = ${keyId} AND (last_used_at IS NULL OR last_used_at <= clock_timestamp() - interval '1 minute')
  `
}

// held until the transaction ends, so a part of the api can count what a client used and record more of it one request
// at a time. the key may have been deleted since the request came in, and then nothing may be recorded with it
export async function lockApiClient(transaction: TransactionSql, client: ApiClient): Promise<void> {
  await lockClientRow(transaction, client.id)

  // read once the lock is held, or it would miss a key deleted while this waited
  const [liveKey] = await transaction`
    SELECT id FROM api_keys.keys WHERE id = ${client.keyId} AND revoked_at IS NULL
  `

  if (!liveKey) {
    throw new KeyRevokedError(client.keyId)
  }
}

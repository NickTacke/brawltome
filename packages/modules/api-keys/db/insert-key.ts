import type { TransactionSql } from '@brawltome/foundation'
import type { ApiKey } from '../domain/keys'
import { generateApiKey, hashApiKey, keyPrefixOf } from '../domain/keys'

// the key is returned once and never stored
export async function insertKey(transaction: TransactionSql, clientId: string, name: string): Promise<ApiKey> {
  const key = generateApiKey()

  await transaction`
    INSERT INTO api_keys.keys (client_id, name, key_hash, key_prefix)
    VALUES (${clientId}, ${name}, ${hashApiKey(key)}, ${keyPrefixOf(key)})
  `

  return key
}

export async function countLiveKeys(transaction: TransactionSql, clientId: string): Promise<number> {
  const [row] = await transaction<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM api_keys.keys WHERE client_id = ${clientId} AND revoked_at IS NULL
  `

  return row?.count ?? 0
}

import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { AccountKey } from '../domain/clients'
import { DEFAULT_REQUEST_LIMIT_PER_WINDOW, MAX_ACCOUNT_KEYS, TooManyKeysError } from '../domain/clients'
import type { ApiKey } from '../domain/keys'
import { lockClientRow } from './client-lock'
import { countLiveKeys, insertKey } from './insert-key'

// a deleted key still answers that it was revoked. only the newest ones do, so an account can't fill the table
const REVOKED_KEYS_KEPT = 20

// null for an account that never made a key
export async function findAccountClientId(sql: Sql, accountId: string): Promise<string | null> {
  const [client] = await sql<Array<{ id: string }>>`SELECT id FROM api_keys.clients WHERE account_id = ${accountId}`

  return client?.id ?? null
}

export async function listAccountKeys(sql: Sql | TransactionSql, accountId: string): Promise<AccountKey[]> {
  return sql<AccountKey[]>`
    SELECT key.id, key.name, key.key_prefix AS prefix, key.created_at AS "createdAt", key.last_used_at AS "lastUsedAt"
    FROM api_keys.keys AS key
    JOIN api_keys.clients AS client ON client.id = key.client_id
    WHERE client.account_id = ${accountId} AND key.revoked_at IS NULL
    ORDER BY key.created_at, key.id
  `
}

// answers the account's keys with the new one, read before it is kept: a key whose answer fails would be lost to its owner
export async function createAccountKey(
  sql: Sql,
  accountId: string,
  name: string,
): Promise<{ key: ApiKey; keys: AccountKey[] }> {
  return sql.begin(async (transaction) => {
    const clientId = await lockAccountClient(transaction, accountId)

    if ((await countLiveKeys(transaction, clientId)) >= MAX_ACCOUNT_KEYS) {
      throw new TooManyKeysError()
    }

    const key = await insertKey(transaction, clientId, name)
    const keys = await listAccountKeys(transaction, accountId)

    return { key, keys }
  })
}

// the update changes nothing, but locks the row, so two keys made at once can't go over the limit
async function lockAccountClient(transaction: TransactionSql, accountId: string): Promise<string> {
  const [client] = await transaction<Array<{ id: string }>>`
    INSERT INTO api_keys.clients (account_id, request_limit_per_window)
    VALUES (${accountId}, ${DEFAULT_REQUEST_LIMIT_PER_WINDOW})
    ON CONFLICT (account_id) DO UPDATE SET request_limit_per_window = clients.request_limit_per_window
    RETURNING id
  `

  if (!client) {
    throw new Error(`lock the api client of account ${accountId}: no row came back`)
  }

  return client.id
}

// a key that is gone already, or another account's, is left alone
export async function deleteAccountKey(sql: Sql, accountId: string, keyId: string): Promise<void> {
  const clientId = await findAccountClientId(sql, accountId)

  if (!clientId) {
    return
  }

  await sql.begin(async (transaction) => {
    await lockClientRow(transaction, clientId)

    await transaction`
      UPDATE api_keys.keys SET revoked_at = clock_timestamp()
      WHERE id = ${keyId} AND client_id = ${clientId} AND revoked_at IS NULL
    `

    await transaction`
      DELETE FROM api_keys.keys WHERE id IN (
        SELECT id FROM api_keys.keys
        WHERE client_id = ${clientId} AND revoked_at IS NOT NULL
        ORDER BY revoked_at DESC, id
        OFFSET ${REVOKED_KEYS_KEPT}
      )
    `
  })
}

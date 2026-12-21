import type { Sql } from '@brawltome/foundation'
import type { Account } from '../domain/accounts'
import type { AccountRow } from './account-row'
import { mapAccount } from './account-row'

interface SessionAccountRow extends AccountRow {
  expires_at: Date
}

const sessionAccountQuery = `SELECT
  users.id,
  identities.provider,
  identities.display_name,
  identities.avatar_hash,
  identities.provider_account_id,
  users.created_at,
  sessions.expires_at
FROM accounts.sessions sessions
JOIN accounts.users users ON users.id = sessions.account_id
JOIN LATERAL (
  SELECT provider, display_name, avatar_hash, provider_account_id
  FROM accounts.oauth_identities
  WHERE account_id = users.id
  ORDER BY (provider = 'discord') DESC, provider, provider_account_id
  LIMIT 1
) identities ON true
WHERE sessions.id = $1`

export async function createSession(
  client: Sql,
  session: { id: string; accountId: string; expiresAt: Date },
): Promise<void> {
  await client.begin(async (transaction) => {
    await transaction.unsafe('INSERT INTO accounts.sessions (id, account_id, expires_at) VALUES ($1, $2, $3)', [
      session.id,
      session.accountId,
      session.expiresAt,
    ])
  })
}

export async function findSessionAccount(
  client: Sql,
  id: string,
): Promise<{ account: Account; expiresAt: Date } | null> {
  return client.begin(async (transaction) => {
    const [current] = await transaction.unsafe<SessionAccountRow[]>(sessionAccountQuery, [id])

    return current ? mapSessionAccount(current) : null
  })
}

export async function extendSession(client: Sql, id: string, expiresAt: Date): Promise<void> {
  await client.begin(async (transaction) => {
    await transaction.unsafe('UPDATE accounts.sessions SET expires_at = $2 WHERE id = $1', [id, expiresAt])
  })
}

export async function deleteSession(client: Sql, id: string): Promise<void> {
  await client.begin(async (transaction) => {
    await transaction.unsafe('DELETE FROM accounts.sessions WHERE id = $1', [id])
  })
}

function mapSessionAccount(row: SessionAccountRow): { account: Account; expiresAt: Date } {
  return { account: mapAccount(row), expiresAt: row.expires_at }
}

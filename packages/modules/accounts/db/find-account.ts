import type { Sql } from '@brawltome/foundation'
import type { Account } from '../domain/accounts'
import type { AccountRow } from './account-row'
import { mapAccount, shownIdentityJoin } from './account-row'

const accountQuery = `SELECT
  users.id,
  identities.provider,
  identities.display_name,
  identities.avatar_hash,
  identities.provider_account_id,
  users.created_at
FROM accounts.users users
${shownIdentityJoin}
WHERE users.id = $1`

export async function findAccount(client: Sql, id: string): Promise<Account | null> {
  const [row] = await client.unsafe<AccountRow[]>(accountQuery, [id])

  return row ? mapAccount(row) : null
}

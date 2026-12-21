import type { Sql } from '@brawltome/foundation'
import type { Account, DiscordSignInProfile } from '../domain/accounts'
import type { AccountRow } from './account-row'
import { mapAccount } from './account-row'

export async function upsertDiscordIdentity(client: Sql, profile: DiscordSignInProfile): Promise<Account> {
  return client.begin(async (transaction) => {
    const lockKey = `discord:${profile.providerAccountId}`

    await transaction.unsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockKey])

    const existing = await transaction.unsafe<AccountRow[]>(
      `SELECT
         users.id,
         identities.provider,
         identities.display_name,
         identities.avatar_hash,
         identities.provider_account_id,
         users.created_at
       FROM accounts.oauth_identities identities
       JOIN accounts.users users ON users.id = identities.account_id
       WHERE identities.provider = 'discord'
         AND identities.provider_account_id = $1`,
      [profile.providerAccountId],
    )

    if (existing[0]) {
      const updated = await transaction.unsafe<AccountRow[]>(
        `UPDATE accounts.oauth_identities identities
         SET display_name = $1,
             avatar_hash = $2,
             updated_at = now()
         FROM accounts.users users
         WHERE identities.provider = 'discord'
           AND identities.provider_account_id = $3
           AND users.id = identities.account_id
         RETURNING
           users.id,
           identities.provider,
           identities.display_name,
           identities.avatar_hash,
           identities.provider_account_id,
           users.created_at`,
        [profile.displayName, profile.avatarHash, profile.providerAccountId],
      )

      return mapAccount(updated[0])
    }

    const [createdUser] = await transaction.unsafe<Array<{ id: string; created_at: Date }>>(
      'INSERT INTO accounts.users DEFAULT VALUES RETURNING id, created_at',
    )

    const [createdIdentity] = await transaction.unsafe<AccountRow[]>(
      `INSERT INTO accounts.oauth_identities (
         provider,
         provider_account_id,
         account_id,
         display_name,
         avatar_hash
       ) VALUES ('discord', $1, $2, $3, $4)
       RETURNING
         $2::uuid AS id,
         provider,
         display_name,
         avatar_hash,
         provider_account_id,
         $5::timestamptz AS created_at`,
      [profile.providerAccountId, createdUser.id, profile.displayName, profile.avatarHash, createdUser.created_at],
    )

    return mapAccount(createdIdentity)
  })
}

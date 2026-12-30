import type { Account } from '../domain/accounts'

export interface AccountRow {
  id: string
  provider: string
  display_name: string
  avatar_hash: string | null
  provider_account_id: string
  created_at: Date
}

// the identity an account shows, for a query that has accounts.users as `users`
export const shownIdentityJoin = `JOIN LATERAL (
  SELECT provider, display_name, avatar_hash, provider_account_id
  FROM accounts.oauth_identities
  WHERE account_id = users.id
  ORDER BY (provider = 'discord') DESC, provider, provider_account_id
  LIMIT 1
) identities ON true`

export function mapAccount(row: AccountRow): Account {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl:
      row.provider === 'discord' && row.avatar_hash
        ? `https://cdn.discordapp.com/avatars/${row.provider_account_id}/${row.avatar_hash}.png`
        : null,
    createdAt: row.created_at,
  }
}

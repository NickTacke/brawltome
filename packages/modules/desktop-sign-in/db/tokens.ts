import type { Sql } from '@brawltome/foundation'
import type { Secret } from '../domain/secrets'
import { hashSecret } from '../domain/secrets'
import type { SignedInPc } from '../domain/tokens'
import { TOKEN_IDLE_DAYS } from '../domain/tokens'

export type LiveToken = { tokenId: string; accountId: string }

function isLive(sql: Sql) {
  return sql`signed_out_at IS NULL AND last_used_at > clock_timestamp() - make_interval(days => ${TOKEN_IDLE_DAYS})`
}

export async function findLiveToken(sql: Sql, token: Secret): Promise<LiveToken | null> {
  const [row] = await sql<Array<LiveToken & { isUseNoted: boolean }>>`
    SELECT id AS "tokenId", account_id AS "accountId",
      last_used_at > clock_timestamp() - interval '1 minute' AS "isUseNoted"
    FROM desktop_sign_in.tokens
    WHERE token_hash = ${hashSecret(token)} AND ${isLive(sql)}
  `

  if (!row) {
    return null
  }

  const { tokenId, accountId, isUseNoted } = row

  if (!isUseNoted) {
    await noteUse(sql, tokenId)
  }

  return { tokenId, accountId }
}

// asked again here, since of many requests at once only the first has to write
async function noteUse(sql: Sql, tokenId: string): Promise<void> {
  await sql`
    UPDATE desktop_sign_in.tokens SET last_used_at = clock_timestamp()
    WHERE id = ${tokenId} AND last_used_at <= clock_timestamp() - interval '1 minute'
  `
}

export async function listSignedInPcs(sql: Sql, accountId: string): Promise<SignedInPc[]> {
  return sql<SignedInPc[]>`
    SELECT id AS "tokenId", device_name AS "deviceName", created_at AS "createdAt", last_used_at AS "lastUsedAt"
    FROM desktop_sign_in.tokens
    WHERE account_id = ${accountId} AND ${isLive(sql)}
    ORDER BY created_at DESC, id
  `
}

// false when the token is another account's or was signed out before
export async function signOutToken(sql: Sql, { tokenId, accountId }: LiveToken): Promise<boolean> {
  const signedOut = await sql`
    UPDATE desktop_sign_in.tokens SET signed_out_at = clock_timestamp()
    WHERE id = ${tokenId} AND account_id = ${accountId} AND signed_out_at IS NULL
  `

  return signedOut.count > 0
}

import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { SiteKey, SiteLimit } from '../domain/clients'
import { SiteHasKeyError } from '../domain/clients'
import type { ApiKey } from '../domain/keys'
import { lockClientRow } from './client-lock'
import { countLiveKeys, insertKey } from './insert-key'

// the sites we invited. each has one live key at a time, and stays the same client when its key is replaced

type NewSiteKey = { site: string; requestLimitPerWindow: number }

// takes the caller's transaction, so a part of the api can set its own limits for the site with it
export async function createSiteKey(
  transaction: TransactionSql,
  { site, requestLimitPerWindow }: NewSiteKey,
): Promise<{ clientId: string; key: ApiKey }> {
  await transaction`
    INSERT INTO api_keys.clients (site_name, request_limit_per_window)
    VALUES (${site}, ${requestLimitPerWindow})
    ON CONFLICT (site_name) DO NOTHING
  `

  const clientId = await lockSite(transaction, site)

  if (!clientId) {
    throw new Error(`make a key for ${site}: it has no client`)
  }

  if ((await countLiveKeys(transaction, clientId)) > 0) {
    throw new SiteHasKeyError(site)
  }

  await transaction`
    UPDATE api_keys.clients SET request_limit_per_window = ${requestLimitPerWindow} WHERE id = ${clientId}
  `

  const key = await insertKey(transaction, clientId, site)

  return { clientId, key }
}

async function lockSite(transaction: TransactionSql, site: string): Promise<string | null> {
  const [client] = await transaction<Array<{ id: string }>>`SELECT id FROM api_keys.clients WHERE site_name = ${site}`

  if (!client) {
    return null
  }

  await lockClientRow(transaction, client.id)

  return client.id
}

// keeps the limit when none is given; null when the site has no live key
export async function setSiteRequestLimit(
  sql: Sql | TransactionSql,
  site: string,
  requestLimitPerWindow: number | undefined,
): Promise<SiteLimit | null> {
  const [limit] = await sql<SiteLimit[]>`
    UPDATE api_keys.clients AS client
    SET request_limit_per_window = coalesce(${requestLimitPerWindow ?? null}::integer, client.request_limit_per_window)
    WHERE client.site_name = ${site}
      AND EXISTS (SELECT 1 FROM api_keys.keys WHERE client_id = client.id AND revoked_at IS NULL)
    RETURNING client.id AS "clientId", client.request_limit_per_window AS "requestLimitPerWindow"
  `

  return limit ?? null
}

// false when the site has no live key
export async function revokeSiteKey(sql: Sql, site: string): Promise<boolean> {
  return sql.begin(async (transaction) => {
    const clientId = await lockSite(transaction, site)

    if (!clientId) {
      return false
    }

    const revoked = await transaction`
      UPDATE api_keys.keys SET revoked_at = clock_timestamp() WHERE client_id = ${clientId} AND revoked_at IS NULL
    `

    return revoked.count > 0
  })
}

export async function listSiteKeys(sql: Sql): Promise<SiteKey[]> {
  return sql<SiteKey[]>`
    SELECT client.id AS "clientId", client.site_name AS site, key.key_prefix AS prefix,
      client.request_limit_per_window AS "requestLimitPerWindow", key.revoked_at IS NOT NULL AS "isRevoked",
      key.created_at AS "createdAt"
    FROM api_keys.keys AS key
    JOIN api_keys.clients AS client ON client.id = key.client_id
    WHERE client.site_name IS NOT NULL
    ORDER BY key.created_at, key.id
  `
}

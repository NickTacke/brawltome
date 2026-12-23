import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ApiClient, SiteKey } from '../domain/clients'
import { SiteHasKeyError } from '../domain/clients'
import type { ApiKey } from '../domain/keys'
import { countLiveKeys, insertKey } from './insert-key'

// the sites we invited. each has one live key at a time, and stays the same client when its key is replaced

type NewSiteKey = { site: string; requestLimitPerWindow: number }

// takes the caller's transaction, so an area can set its own limits for the site with it
export async function createSiteKey(
  transaction: TransactionSql,
  { site, requestLimitPerWindow }: NewSiteKey,
): Promise<{ client: ApiClient; key: ApiKey }> {
  const [client] = await transaction<ApiClient[]>`
    INSERT INTO api_keys.clients (site_name, request_limit_per_window)
    VALUES (${site}, ${requestLimitPerWindow})
    ON CONFLICT (site_name) DO UPDATE SET request_limit_per_window = EXCLUDED.request_limit_per_window
    RETURNING id, request_limit_per_window AS "requestLimitPerWindow"
  `

  if (!client) {
    throw new Error(`make a key for ${site}: no client came back`)
  }

  if ((await countLiveKeys(transaction, client.id)) > 0) {
    throw new SiteHasKeyError(site)
  }

  const key = await insertKey(transaction, client.id, site)

  return { client, key }
}

// keeps the limit when none is given; null when the site has no live key
export async function setSiteRequestLimit(
  sql: Sql | TransactionSql,
  site: string,
  requestLimitPerWindow: number | undefined,
): Promise<ApiClient | null> {
  const [client] = await sql<ApiClient[]>`
    UPDATE api_keys.clients AS client
    SET request_limit_per_window = coalesce(${requestLimitPerWindow ?? null}::integer, client.request_limit_per_window)
    WHERE client.site_name = ${site}
      AND EXISTS (SELECT 1 FROM api_keys.keys WHERE client_id = client.id AND revoked_at IS NULL)
    RETURNING client.id, client.request_limit_per_window AS "requestLimitPerWindow"
  `

  return client ?? null
}

// false when the site has no live key
export async function revokeSiteKey(sql: Sql, site: string): Promise<boolean> {
  const revoked = await sql`
    UPDATE api_keys.keys AS key SET revoked_at = clock_timestamp()
    FROM api_keys.clients AS client
    WHERE client.id = key.client_id AND client.site_name = ${site} AND key.revoked_at IS NULL
  `

  return revoked.count > 0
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

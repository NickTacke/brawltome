import type { Sql } from '@brawltome/foundation'
import type { ApiKey } from './keys'
import { generateApiKey, hashApiKey, keyPrefixOf, parseApiKey } from './keys'

// the sites invited to the replay api. a key is made once, handed over, and only its hash is kept

export type ApiClient = {
  id: string
  name: string
  keyPrefix: string
  dailyParseLimit: number
  requestLimitPerWindow: number
}

export type ClientAuthentication =
  | { status: 'active'; client: ApiClient }
  | { status: 'revoked' }
  // no key, a malformed one, or one never made
  | { status: 'unknown' }

export type ClientListing = ApiClient & { status: 'active' | 'revoked'; createdAt: Date }

export type ClientLimits = { dailyParseLimit?: number; requestLimitPerWindow?: number }

export class ClientNameTakenError extends Error {}

/** Makes a client with a new key; the key is returned once and never stored. */
export async function createClient(
  sql: Sql,
  input: { name: string; dailyParseLimit: number; requestLimitPerWindow: number },
): Promise<{ client: ApiClient; key: ApiKey }> {
  const key = generateApiKey()

  const [client] = await sql<ApiClient[]>`
    INSERT INTO replay_api.clients (name, key_hash, key_prefix, daily_parse_limit, request_limit_per_window)
    VALUES (${input.name}, ${hashApiKey(key)}, ${keyPrefixOf(key)}, ${input.dailyParseLimit},
      ${input.requestLimitPerWindow})
    ON CONFLICT (name) WHERE status = 'active' DO NOTHING
    RETURNING id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow"
  `

  if (!client) {
    throw new ClientNameTakenError(`create replay-api client ${input.name}: it has a live key already`)
  }

  return { client, key }
}

/** Changes a live key's limits, keeping the ones the caller leaves out; null when the site has no live key. */
export async function setClientLimits(sql: Sql, name: string, limits: ClientLimits): Promise<ApiClient | null> {
  const [client] = await sql<ApiClient[]>`
    UPDATE replay_api.clients SET
      daily_parse_limit = coalesce(${limits.dailyParseLimit ?? null}::integer, daily_parse_limit),
      request_limit_per_window = coalesce(${limits.requestLimitPerWindow ?? null}::integer, request_limit_per_window)
    WHERE name = ${name} AND status = 'active'
    RETURNING id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow"
  `

  return client ?? null
}

/** Ends the live key of the named client; false when it has none. */
export async function revokeClient(sql: Sql, name: string): Promise<boolean> {
  const revoked = await sql`
    UPDATE replay_api.clients SET status = 'revoked' WHERE name = ${name} AND status = 'active'
  `

  return revoked.count === 1
}

/** The client a request's key belongs to. */
export async function authenticateClient(sql: Sql, rawKey: string | undefined): Promise<ClientAuthentication> {
  const key = parseApiKey(rawKey)

  if (!key) {
    return { status: 'unknown' }
  }

  const [row] = await sql<Array<ApiClient & { status: 'active' | 'revoked' }>>`
    SELECT id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", status
    FROM replay_api.clients WHERE key_hash = ${hashApiKey(key)}
  `

  if (!row) {
    return { status: 'unknown' }
  }

  if (row.status === 'revoked') {
    return { status: 'revoked' }
  }

  const client = {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    dailyParseLimit: row.dailyParseLimit,
    requestLimitPerWindow: row.requestLimitPerWindow,
  }

  return { status: 'active', client }
}

export async function listClients(sql: Sql): Promise<ClientListing[]> {
  return sql<ClientListing[]>`
    SELECT id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", status, created_at AS "createdAt"
    FROM replay_api.clients ORDER BY created_at
  `
}

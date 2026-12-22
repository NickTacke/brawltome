import type { Sql } from '@brawltome/foundation'
import type { ApiKey } from './keys'
import { generateApiKey, hashApiKey, keyPrefixOf, parseApiKey } from './keys'

// the sites with a key to the replay api: the invited ones, and public ones anybody made. a key is made once, handed
// over, and only its hash is kept

export type ApiClient = {
  id: string
  name: string
  keyPrefix: string
  dailyParseLimit: number
  requestLimitPerWindow: number
  // shares one daily limit with every other public client, and waits behind the invited ones
  isPublic: boolean
}

export type ClientAuthentication =
  | { status: 'active'; client: ApiClient }
  | { status: 'revoked' }
  // no key, a malformed one, or one never made
  | { status: 'unknown' }

export type ClientListing = ApiClient & { status: 'active' | 'revoked'; createdAt: Date }

export type ClientLimits = { dailyParseLimit?: number; requestLimitPerWindow?: number }

export class ClientNameTakenError extends Error {}

// the key is returned once and never stored
export async function createClient(
  sql: Sql,
  input: { name: string; dailyParseLimit: number; requestLimitPerWindow: number; isPublic?: boolean },
): Promise<{ client: ApiClient; key: ApiKey }> {
  const key = generateApiKey()

  const [client] = await sql<ApiClient[]>`
    INSERT INTO replay_api.clients (name, key_hash, key_prefix, daily_parse_limit, request_limit_per_window,
      is_public)
    VALUES (${input.name}, ${hashApiKey(key)}, ${keyPrefixOf(key)}, ${input.dailyParseLimit},
      ${input.requestLimitPerWindow}, ${input.isPublic ?? false})
    ON CONFLICT (name) WHERE status = 'active' DO NOTHING
    RETURNING id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", is_public AS "isPublic"
  `

  if (!client) {
    throw new ClientNameTakenError(`create replay-api client ${input.name}: it has a live key already`)
  }

  return { client, key }
}

// keeps the limits the caller leaves out; null when the client has no live key
export async function setClientLimits(sql: Sql, name: string, limits: ClientLimits): Promise<ApiClient | null> {
  const [client] = await sql<ApiClient[]>`
    UPDATE replay_api.clients SET
      daily_parse_limit = coalesce(${limits.dailyParseLimit ?? null}::integer, daily_parse_limit),
      request_limit_per_window = coalesce(${limits.requestLimitPerWindow ?? null}::integer, request_limit_per_window)
    WHERE name = ${name} AND status = 'active'
    RETURNING id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", is_public AS "isPublic"
  `

  return client ?? null
}

// false when the client has no live key
export async function revokeClient(sql: Sql, name: string): Promise<boolean> {
  const revoked = await sql`
    UPDATE replay_api.clients SET status = 'revoked' WHERE name = ${name} AND status = 'active'
  `

  return revoked.count === 1
}

export async function authenticateClient(sql: Sql, rawKey: string | undefined): Promise<ClientAuthentication> {
  const key = parseApiKey(rawKey)

  if (!key) {
    return { status: 'unknown' }
  }

  const [row] = await sql<Array<ApiClient & { status: 'active' | 'revoked' }>>`
    SELECT id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", is_public AS "isPublic", status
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
    isPublic: row.isPublic,
  }

  return { status: 'active', client }
}

export async function listClients(sql: Sql): Promise<ClientListing[]> {
  return sql<ClientListing[]>`
    SELECT id, name, key_prefix AS "keyPrefix", daily_parse_limit AS "dailyParseLimit",
      request_limit_per_window AS "requestLimitPerWindow", is_public AS "isPublic", status, created_at AS "createdAt"
    FROM replay_api.clients ORDER BY created_at
  `
}

import type { ApiClient } from '@brawltome/api-keys'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import { DEFAULT_PUBLIC_DAILY_PARSE_LIMIT } from '../../domain/client-limits'

export type ReplayLimits = {
  dailyParseLimit: number
  // shares one daily limit with every other public client, and waits behind the invited ones
  isPublic: boolean
}

export type ReplayClient = ApiClient & ReplayLimits

// anybody with an account can have a key, so only a client with limits of its own has a row
const publicLimits: ReplayLimits = { dailyParseLimit: DEFAULT_PUBLIC_DAILY_PARSE_LIMIT, isPublic: true }

export async function readClientLimits(sql: Sql | TransactionSql, clientId: string | null): Promise<ReplayLimits> {
  const [limits] = await sql<ReplayLimits[]>`
    SELECT daily_parse_limit AS "dailyParseLimit", is_public AS "isPublic"
    FROM replay_api.client_limits WHERE client_id = ${clientId}
  `

  return limits ?? publicLimits
}

export async function setClientLimits(
  transaction: TransactionSql,
  clientId: string,
  { dailyParseLimit, isPublic }: ReplayLimits,
): Promise<void> {
  await transaction`
    INSERT INTO replay_api.client_limits (client_id, daily_parse_limit, is_public)
    VALUES (${clientId}, ${dailyParseLimit}, ${isPublic})
    ON CONFLICT (client_id) DO UPDATE
    SET daily_parse_limit = EXCLUDED.daily_parse_limit, is_public = EXCLUDED.is_public
  `
}

import type { ApiUsageContract } from '@brawltome/contracts'
import { API_USAGE_DAYS } from '@brawltome/contracts'
import type { Sql, TransactionSql } from '@brawltome/foundation'
import { readClientLimits } from './client-limits'

// a file sent again on another day moves its parse to that day, so the days are counted on their own

export async function countFileToday(transaction: TransactionSql, clientId: string): Promise<void> {
  await transaction`
    INSERT INTO replay_api.daily_files AS daily (client_id, day, files)
    VALUES (${clientId}, (statement_timestamp() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (client_id, day) DO UPDATE SET files = daily.files + 1
  `

  await transaction`
    DELETE FROM replay_api.daily_files
    WHERE client_id = ${clientId}
      AND day <= (statement_timestamp() AT TIME ZONE 'UTC')::date - ${API_USAGE_DAYS}::integer
  `
}

// for the account page. an account without a key is no client yet, and sees what it would be allowed
export async function readReplayUsage(sql: Sql, clientId: string | null): Promise<ApiUsageContract> {
  const { dailyParseLimit } = await readClientLimits(sql, clientId)

  const recentDays = await sql<Array<{ day: string; used: number }>>`
    SELECT to_char(today.day - back.days, 'YYYY-MM-DD') AS day, coalesce(daily.files, 0) AS used
    FROM (SELECT (statement_timestamp() AT TIME ZONE 'UTC')::date AS day) AS today
    CROSS JOIN generate_series(0, ${API_USAGE_DAYS - 1}::integer) AS back(days)
    LEFT JOIN replay_api.daily_files AS daily
      ON daily.client_id = ${clientId}::uuid AND daily.day = today.day - back.days
    ORDER BY back.days DESC
  `

  return { area: 'replays', dailyLimit: dailyParseLimit, recentDays: [...recentDays] }
}

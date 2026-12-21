import type { Database } from '@brawltome/foundation'

export async function listAwaitingInteractiveRefreshes(database: Database): Promise<string[]> {
  const client = database.sql

  // a live reservation is left to its request, which activates it itself; only expired ones were left behind
  const rows = await client<Array<{ id: string }>>`
    SELECT id FROM queue.operations
    WHERE kind IN ('interactive-player-refresh', 'clan-refresh') AND status = 'awaiting_admission'
      AND reservation_expires_at <= clock_timestamp()
    ORDER BY created_at, id
    LIMIT 100
  `

  return rows.map(({ id }) => id)
}

import type { Sql } from '@brawltome/foundation'
import type { PrimaryMonitoringSnapshot } from '../domain/accounts'
import type { PrimaryPlayerRow } from './primary-player-verification'

export async function readPrimaryMonitoringSnapshot(client: Sql): Promise<PrimaryMonitoringSnapshot> {
  return client.begin('ISOLATION LEVEL REPEATABLE READ READ ONLY', async (transaction) => {
    const [clock] = await transaction.unsafe<Array<{ observed_at: Date }>>('SELECT clock_timestamp() AS observed_at')

    const rows = await transaction.unsafe<PrimaryPlayerRow[]>(
      `SELECT account_id, brawlhalla_id::int, player_name, verified_at, verification_attempt_id
       FROM accounts.primary_players
       ORDER BY brawlhalla_id`,
    )

    return {
      observedAt: clock.observed_at,
      targets: rows.map(({ brawlhalla_id, verified_at, verification_attempt_id }) => ({
        assignmentId: verification_attempt_id,
        brawlhallaId: brawlhalla_id,
        verifiedAt: verified_at,
      })),
    }
  })
}

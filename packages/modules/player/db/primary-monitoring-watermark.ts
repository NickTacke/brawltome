import type { Queryable } from '@brawltome/foundation'
import type { ReconcileObservationWatermark } from '@brawltome/queue'

// one row: the snapshot time primary monitoring was last reconciled against, so a slow replica can't undo a newer one
export const primaryMonitoringWatermark: ReconcileObservationWatermark = {
  async isSuperseded(sql: Queryable, observedAt: Date): Promise<boolean> {
    const [previous] = await sql<Array<{ observed_at: Date }>>`
      SELECT observed_at
      FROM players.primary_monitoring_reconciliation
      WHERE singleton
      FOR UPDATE
    `

    return previous !== undefined && previous.observed_at.getTime() >= observedAt.getTime()
  },

  async record(sql: Queryable, observedAt: Date): Promise<void> {
    await sql`
      INSERT INTO players.primary_monitoring_reconciliation (singleton, observed_at)
      VALUES (true, ${observedAt})
      ON CONFLICT (singleton) DO UPDATE SET observed_at = EXCLUDED.observed_at
    `
  },
}

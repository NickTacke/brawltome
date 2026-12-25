import type { Queryable } from '@brawltome/foundation'

export async function republishToDiscovery(sql: Queryable, brawlhallaIds: number[]): Promise<void> {
  await sql`
    WITH version AS (
      UPDATE players.discovery_state
      SET source_version = source_version + 1
      WHERE singleton
      RETURNING source_version
    )
    INSERT INTO players.discovery_outbox (brawlhalla_id, source_version)
    SELECT changed.brawlhalla_id, version.source_version
    FROM unnest(${brawlhallaIds}::integer[]) AS changed(brawlhalla_id)
    CROSS JOIN version
  `
}

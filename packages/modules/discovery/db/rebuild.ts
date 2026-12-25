import type { Sql } from '@brawltome/foundation'
import type { ReconciliationSnapshot } from '../domain/reconciliation-terms'
import { replaceGenerationFromStream } from './replace-generation'
import { StaleProjectionSnapshotError } from './stale-projection-snapshot'

export async function rebuild(client: Sql, snapshot: ReconciliationSnapshot): Promise<void> {
  const { owner } = snapshot

  await client.begin(async (sql) => {
    await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery:${owner}`}, 200))`

    const [active] = await sql<Array<{ source_version: string | number }>>`
      SELECT source_version
      FROM discovery.generations WHERE entity_kind = ${owner} AND active FOR UPDATE
    `

    if (Number(active.source_version) > snapshot.stream.sourceVersion) {
      throw new StaleProjectionSnapshotError()
    }

    await replaceGenerationFromStream(sql, snapshot)
  })
}

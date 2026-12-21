import type { Sql } from '@brawltome/foundation'
import type { ProjectionOwner } from '../domain/model'
import type { ProjectionChange } from './projection-changes'

export async function applyEvents(
  client: Sql,
  owner: ProjectionOwner,
  changes: ProjectionChange[],
  operationId?: string,
  authorizeEffect?: () => Promise<boolean>,
): Promise<{ appliedEvents: number }> {
  if (changes.length === 0 && !operationId) {
    return { appliedEvents: 0 }
  }

  return client.begin(async (sql) => {
    if (operationId) {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery-effect:${operationId}`}, 200))`
      if (authorizeEffect && !(await authorizeEffect())) {
        throw new Error('Discovery effect lease is no longer active')
      }
    }

    await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery:${owner}`}, 200))`

    const [generation] = await sql<Array<{ generation_id: string; source_version: string | number }>>`
      SELECT generation_id, source_version
      FROM discovery.generations WHERE entity_kind = ${owner} AND active FOR UPDATE
    `

    const insertedReceipts = await sql<Array<{ event_id: string }>>`
      INSERT INTO discovery.event_receipts (entity_kind, event_id)
      SELECT ${owner}, event_id
      FROM unnest(${changes.map(({ eventId }) => eventId)}::uuid[]) AS receipt(event_id)
      ON CONFLICT DO NOTHING
      RETURNING event_id
    `

    const insertedEventIds = new Set(insertedReceipts.map(({ event_id }) => event_id))
    const snapshotVersion = Number(generation.source_version)
    const processedEventIds = new Set<string>()
    let projectedVersion = snapshotVersion

    for (const change of changes) {
      if (!insertedEventIds.has(change.eventId) || processedEventIds.has(change.eventId)) {
        continue
      }

      processedEventIds.add(change.eventId)
      // events carry the source version their fact was read at. a bulk write enqueues many events under one version
      // and delivery splits them into batches, so an event at the version the generation already reached still holds
      // a current fact; only strictly older facts are stale
      if (change.sourceVersion >= snapshotVersion && change.sourceVersion >= projectedVersion) {
        await change.replace(sql, generation.generation_id)

        projectedVersion = change.sourceVersion
      }
    }

    const appliedEvents = insertedReceipts.length

    await sql`
      UPDATE discovery.generations
      SET source_version = GREATEST(source_version, ${projectedVersion})
      WHERE entity_kind = ${owner} AND generation_id = ${generation.generation_id}
    `

    if (operationId) {
      await sql`
        INSERT INTO discovery.projection_effects (operation_id, entity_kind, source_version)
        VALUES (${operationId}::uuid, ${owner}, ${projectedVersion})
        ON CONFLICT DO NOTHING
      `
    }

    return { appliedEvents }
  })
}

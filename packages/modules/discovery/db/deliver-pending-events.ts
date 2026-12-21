import type { Sql } from '@brawltome/foundation'
import { applyEvents } from './apply-events'
import { readPendingChanges } from './projection-changes'
import type { OwnedSource } from './projection-source'

export async function deliverPendingEvents(
  client: Sql,
  owned: OwnedSource,
  limit: number,
  operationId?: string,
  authorizeEffect?: () => Promise<boolean>,
) {
  const { owner } = owned
  const changes = await readPendingChanges(owned, limit)
  const result = await applyEvents(client, owner, changes, operationId, authorizeEffect)
  const eventIds = changes.map(({ eventId }) => eventId)

  await owned.source.acknowledgeEvents(eventIds)
  if (operationId) {
    await client`
      UPDATE discovery.projection_effects
      SET acknowledged_at = COALESCE(acknowledged_at, clock_timestamp())
      WHERE operation_id = ${operationId}::uuid AND entity_kind = ${owner}
    `
  }

  return { ...result, eventIds }
}

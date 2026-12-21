import type { Queryable } from '@brawltome/foundation'
import type { ClanProjectionEvent, PlayerProjectionEvent } from '../domain/model'
import { replaceClan } from './clan-terms'
import { replacePlayer } from './player-terms'
import type { OwnedSource } from './projection-source'

// one event, ready to apply to the active generation whichever owner it belongs to
export type ProjectionChange = {
  eventId: string
  sourceVersion: number
  replace: (sql: Queryable, generationId: string) => Promise<void>
}

export function playerChanges(events: PlayerProjectionEvent[]): ProjectionChange[] {
  return events.map((event) => ({
    eventId: event.eventId,
    sourceVersion: event.sourceVersion,
    replace: (sql, generationId) => replacePlayer(sql, generationId, event.fact, event.brawlhallaId),
  }))
}

function clanChanges(events: ClanProjectionEvent[]): ProjectionChange[] {
  return events.map((event) => ({
    eventId: event.eventId,
    sourceVersion: event.sourceVersion,
    replace: (sql, generationId) => replaceClan(sql, generationId, event.fact, event.clanId),
  }))
}

export async function readPendingChanges(owned: OwnedSource, limit: number): Promise<ProjectionChange[]> {
  if (owned.owner === 'player') {
    return playerChanges(await owned.source.pendingEvents(limit))
  }

  return clanChanges(await owned.source.pendingEvents(limit))
}

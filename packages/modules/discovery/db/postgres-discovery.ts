import type { Database } from '@brawltome/foundation'
import type {
  ClanProjectionSnapshot,
  ClanProjectionSource,
  DiscoveryQueries,
  PlayerProjectionEvent,
  PlayerProjectionSnapshot,
  PlayerProjectionSource,
  ProjectionOwner,
  ReconciliationResult,
} from '../domain/model'
import { applyEvents } from './apply-events'
import { deliverPendingEvents } from './deliver-pending-events'
import { projectionEffectState, reconciliationEffectApplied } from './effect-state'
import { playerChanges } from './projection-changes'
import { eagerClanSnapshot, eagerPlayerSnapshot } from './projection-source'
import { rebuild, rebuildFrom } from './rebuild'
import { reconcile } from './reconcile'
import { reconciliationDue } from './reconciliation-due'
import { search } from './search'

export type PostgresDiscovery = DiscoveryQueries & {
  applyPlayerEvents(
    events: PlayerProjectionEvent[],
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number }>
  deliverPendingPlayers(
    source: PlayerProjectionSource,
    limit: number,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number; eventIds: string[] }>
  deliverPendingClans(
    source: ClanProjectionSource,
    limit: number,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number; eventIds: string[] }>
  rebuildPlayers(snapshot: PlayerProjectionSnapshot): Promise<void>
  rebuildClans(snapshot: ClanProjectionSnapshot): Promise<void>
  rebuildPlayersFrom(source: PlayerProjectionSource): Promise<void>
  rebuildClansFrom(source: ClanProjectionSource): Promise<void>
  reconcilePlayers(
    source: PlayerProjectionSource,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<ReconciliationResult>
  reconcileClans(
    source: ClanProjectionSource,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<ReconciliationResult>
  reconciliationDue(owner: ProjectionOwner, intervalMs: number): Promise<boolean>
  reconciliationEffectApplied(operationId: string): Promise<boolean>
  projectionEffectState(owner: ProjectionOwner, operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
  playerProjectionEffectState(operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
  clanProjectionEffectState(operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
}

export function createPostgresDiscovery(database: Database): PostgresDiscovery {
  const client = database.sql

  return {
    search: (rawQuery) => search(client, rawQuery),
    applyPlayerEvents: (events, operationId, authorizeEffect) =>
      applyEvents(client, 'player', playerChanges(events), operationId, authorizeEffect),
    deliverPendingPlayers: (source, limit, operationId, authorizeEffect) =>
      deliverPendingEvents(client, { owner: 'player', source }, limit, operationId, authorizeEffect),
    deliverPendingClans: (source, limit, operationId, authorizeEffect) =>
      deliverPendingEvents(client, { owner: 'clan', source }, limit, operationId, authorizeEffect),
    rebuildPlayers: (snapshot) => rebuild(client, eagerPlayerSnapshot(snapshot)),
    rebuildClans: (snapshot) => rebuild(client, eagerClanSnapshot(snapshot)),
    rebuildPlayersFrom: (source) => rebuildFrom(client, { owner: 'player', source }),
    rebuildClansFrom: (source) => rebuildFrom(client, { owner: 'clan', source }),
    reconcilePlayers: (source, operationId, authorizeEffect) =>
      reconcile(client, { owner: 'player', source }, operationId, authorizeEffect),
    reconcileClans: (source, operationId, authorizeEffect) =>
      reconcile(client, { owner: 'clan', source }, operationId, authorizeEffect),
    reconciliationDue: (owner, intervalMs) => reconciliationDue(client, owner, intervalMs),
    reconciliationEffectApplied: (operationId) => reconciliationEffectApplied(client, operationId),
    projectionEffectState: (owner, operationId) => projectionEffectState(client, owner, operationId),
    playerProjectionEffectState: (operationId) => projectionEffectState(client, 'player', operationId),
    clanProjectionEffectState: (operationId) => projectionEffectState(client, 'clan', operationId),
  }
}

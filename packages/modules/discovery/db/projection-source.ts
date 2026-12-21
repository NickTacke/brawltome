import type {
  ClanProjectionSnapshot,
  ClanProjectionSource,
  PlayerProjectionSnapshot,
  PlayerProjectionSource,
  ProjectionSnapshot,
  ProjectionSnapshotStream,
} from '../domain/model'
import type { ReconciliationSnapshot } from '../domain/reconciliation-terms'

export type OwnedSource =
  | { owner: 'player'; source: PlayerProjectionSource }
  | { owner: 'clan'; source: ClanProjectionSource }

function eagerStream<Fact>(
  snapshot: ProjectionSnapshot<Fact>,
  compare: (left: Fact, right: Fact) => number,
): ProjectionSnapshotStream<Fact> {
  const facts = [...snapshot.facts].sort(compare)

  return {
    sourceVersion: snapshot.sourceVersion,
    pendingEventCount: snapshot.pendingEventCount ?? 0,
    oldestPendingAt: snapshot.oldestPendingAt ?? null,
    async *facts() {
      for (const fact of facts) {
        yield fact
      }
    },
  }
}

export function eagerPlayerSnapshot(snapshot: PlayerProjectionSnapshot): ReconciliationSnapshot {
  return { owner: 'player', stream: eagerStream(snapshot, (left, right) => left.brawlhallaId - right.brawlhallaId) }
}

export function eagerClanSnapshot(snapshot: ClanProjectionSnapshot): ReconciliationSnapshot {
  return { owner: 'clan', stream: eagerStream(snapshot, (left, right) => left.clanId - right.clanId) }
}

export async function readEagerSnapshot(owned: OwnedSource): Promise<ReconciliationSnapshot> {
  if (owned.owner === 'player') {
    return eagerPlayerSnapshot(await owned.source.snapshot())
  }

  return eagerClanSnapshot(await owned.source.snapshot())
}

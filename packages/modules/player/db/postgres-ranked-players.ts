import type { Database } from '@brawltome/foundation'
import type { RankedPlayerQueries } from '../ranked/model'
import type { V0RankedSnapshot } from '../ranked/source'
import { applyRankedSnapshot } from './apply-ranked-snapshot'
import type { CanonicalRankedEffect, CanonicalWriteResult, FencedResult } from './ranked-write'
import type { CareerMainLegendResolver } from './read-ranked-profile'
import { readRankedProfile } from './read-ranked-profile'
import type { RankedReference } from './read-ranked-reference'
import { readRankedReference } from './read-ranked-reference'
import { recordRankedCheck } from './record-ranked-check'

export function createPostgresRankedPlayers(
  database: Database,
  options: {
    resolveCareerMainLegend?: CareerMainLegendResolver
    now?: () => Date
  } = {},
): RankedPlayerQueries & {
  referenceById(brawlhallaId: number): Promise<RankedReference | null>
  recordChecked(brawlhallaId: number, effect: CanonicalRankedEffect): Promise<FencedResult>
  applySnapshot(snapshot: V0RankedSnapshot, effect: CanonicalRankedEffect): Promise<CanonicalWriteResult>
} {
  const { resolveCareerMainLegend, now = () => new Date() } = options

  return {
    referenceById: (brawlhallaId) => readRankedReference(database, brawlhallaId),

    byId: (brawlhallaId) => readRankedProfile(database, brawlhallaId, { now, resolveCareerMainLegend }),

    recordChecked: (brawlhallaId, effect) => recordRankedCheck(database, brawlhallaId, effect),

    applySnapshot: (snapshot, effect) => applyRankedSnapshot(database, snapshot, effect),
  }
}

export type PostgresRankedPlayers = ReturnType<typeof createPostgresRankedPlayers>

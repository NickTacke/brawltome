import type { Database } from '@brawltome/foundation'
import type { RankedPlayerQueries } from '../../domain/ranked-profile'
import type { CanonicalRankedEffect, CanonicalWriteResult, FencedResult } from '../../domain/ranked-write'
import type { V0RankedSnapshot } from '../../source/ranked-snapshot'
import { applyRankedSnapshot } from './apply-snapshot'
import type { CareerMainLegendResolver } from './read-profile'
import { readRankedProfile } from './read-profile'
import type { RankedReference } from './read-reference'
import { readRankedReference } from './read-reference'
import { recordRankedCheck } from './record-check'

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

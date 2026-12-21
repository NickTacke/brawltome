import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import type { LeaderboardView } from '../domain/leaderboard-views'

export type SnapshotRow = {
  snapshot_id: string
  generation_id: string
  mode: LeaderboardMode
  scope: LeaderboardScope
  observed_at: Date
  published_at: Date
  expected_next_publication_at: Date
  provenance: Record<string, unknown>
  row_count: number
  latest_failure_at: Date | null
} & (
  | {
      page_depth: number
      source: 'brawlhalla-v1-ranked-leaderboard'
      source_contract_version: 1 | 2
    }
  | {
      page_depth: null
      source: 'v2-legacy'
      source_contract_version: 1
    }
)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function publishedProvenance(
  snapshot: SnapshotRow,
): Extract<LeaderboardView, { status: 'fresh' | 'stale' }>['provenance'] {
  if (snapshot.source === 'brawlhalla-v1-ranked-leaderboard') {
    if (snapshot.page_depth === null) {
      throw new Error('stored V1 leaderboard provenance has no page depth')
    }

    let pageDepth = snapshot.page_depth
    const scopePageDepths = snapshot.provenance.scopePageDepths

    if (scopePageDepths !== undefined) {
      if (!isRecord(scopePageDepths)) {
        throw new Error('stored V1 leaderboard scope depths are invalid')
      }

      const scopePageDepth = scopePageDepths[snapshot.scope]

      if (typeof scopePageDepth !== 'number' || !Number.isSafeInteger(scopePageDepth) || scopePageDepth < 1) {
        throw new Error('stored V1 leaderboard scope depth is invalid')
      }

      pageDepth = scopePageDepth
    }

    return {
      source: snapshot.source,
      contractVersion: snapshot.source_contract_version,
      pageDepth,
    }
  }

  const sourceChecksum = snapshot.provenance.sourceChecksum
  const importedAt = snapshot.provenance.importedAt

  if (
    typeof sourceChecksum !== 'string' ||
    !/^[a-f0-9]{64}$/u.test(sourceChecksum) ||
    typeof importedAt !== 'string' ||
    snapshot.provenance.completeness !== 'frozen-repository-rows'
  ) {
    throw new Error('stored legacy leaderboard provenance is invalid')
  }

  return {
    source: snapshot.source,
    contractVersion: snapshot.source_contract_version,
    sourceChecksum,
    importedAt,
    completeness: 'frozen-repository-rows',
  }
}

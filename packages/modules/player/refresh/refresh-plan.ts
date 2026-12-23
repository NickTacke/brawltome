import { CAREER_FRESHNESS_SECONDS } from '../domain/career-profile'
import { RANKED_FRESHNESS_SECONDS } from '../domain/ranked-profile'

export type PlayerRefreshSection = 'ranked' | 'stats'

export type PlayerRefreshPlan = {
  staleSections: PlayerRefreshSection[]
  dedupeKey: string
}

type StoredSections = {
  ranked: { lastSuccessAt: Date | null } | null
  career: { lastSuccessAt: Date | null; snapshotSource: string | null } | null
}

function toEpochMs(value: Date | string | null | undefined): number {
  if (!value) {
    return 0
  }

  const milliseconds = new Date(value).getTime()

  return Number.isFinite(milliseconds) ? milliseconds : 0
}

function isMissingOrOlderThan(value: Date | null | undefined, maxAgeSeconds: number, now: number): boolean {
  return !value || now - value.getTime() > maxAgeSeconds * 1_000
}

// null when nothing is stale. a stats snapshot from the V2 import counts as stale whatever its age
export function planPlayerRefresh(brawlhallaId: number, stored: StoredSections, now: number): PlayerRefreshPlan | null {
  const isRankedStale = isMissingOrOlderThan(stored.ranked?.lastSuccessAt, RANKED_FRESHNESS_SECONDS, now)

  const isStatsStale =
    stored.career?.snapshotSource === 'legacy-v2' ||
    isMissingOrOlderThan(stored.career?.lastSuccessAt, CAREER_FRESHNESS_SECONDS, now)

  const staleSections: PlayerRefreshSection[] = []

  if (isRankedStale) {
    staleSections.push('ranked')
  }

  if (isStatsStale) {
    staleSections.push('stats')
  }

  if (staleSections.length === 0) {
    return null
  }

  const dedupeKey = [
    'player',
    brawlhallaId,
    `ranked:${toEpochMs(stored.ranked?.lastSuccessAt)}`,
    `stats:${toEpochMs(stored.career?.lastSuccessAt)}`,
    `sections:${staleSections.join(',')}`,
  ].join(':')

  return { staleSections, dedupeKey }
}

// the key the 0.1.4 overlay route builds, so a lookup from either desktop route joins the same refresh
export function desktopPlayerRefreshKey(brawlhallaId: number, rankedLastSuccessAt: Date | null | undefined): string {
  return `desktop-player:${brawlhallaId}:ranked:${toEpochMs(rankedLastSuccessAt)}`
}

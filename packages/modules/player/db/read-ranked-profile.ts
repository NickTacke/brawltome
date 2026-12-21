import type { Database, Queryable } from '@brawltome/foundation'
import type { MainLegend, RankedPlayerProfile } from '../ranked/model'
import { RANKED_FRESHNESS_SECONDS, rankedFreshness } from '../ranked/model'
import { readCrawlOnlyRows } from './crawl-only-standings'
import type { RankedSnapshotRows } from './map-ranked-snapshot'
import { mapRankedSnapshot } from './map-ranked-snapshot'
import type { RefreshedProfileRow } from './ranked-profile-rows'
import {
  readFixedTeamRows,
  readHistoryRows,
  readLegendRows,
  readProfileRow,
  readSoloQueueRows,
} from './ranked-profile-rows'

export type CareerMainLegendResolver = (brawlhallaId: number) => Promise<Omit<MainLegend, 'source'> | null>

type RankedProfileOptions = {
  now: () => Date
  resolveCareerMainLegend?: CareerMainLegendResolver
}

async function readSnapshotRows(
  sql: Queryable,
  brawlhallaId: number,
  profile: RefreshedProfileRow,
): Promise<RankedSnapshotRows> {
  const [legends, fixedTeams, soloQueue, history, crawlOnly] = await Promise.all([
    readLegendRows(sql, brawlhallaId),
    readFixedTeamRows(sql, brawlhallaId),
    readSoloQueueRows(sql, brawlhallaId),
    readHistoryRows(sql, brawlhallaId),
    readCrawlOnlyRows(sql, brawlhallaId, profile.last_success_at),
  ])

  return { profile, legends, fixedTeams, soloQueue, history, crawlOnly }
}

async function readStoredProfile(
  sql: Queryable,
  brawlhallaId: number,
  now: () => Date,
): Promise<RankedPlayerProfile | null> {
  const profile = await readProfileRow(sql, brawlhallaId)

  if (!profile) {
    return null
  }

  const state = {
    brawlhallaId,
    checkedAt: profile.checked_at,
    lastSuccessAt: profile.last_success_at,
    freshness: rankedFreshness(profile.last_success_at, now()),
    freshForSeconds: RANKED_FRESHNESS_SECONDS,
  }

  if (!profile.last_success_at) {
    return { ...state, snapshot: null }
  }

  const rows = await readSnapshotRows(sql, brawlhallaId, profile)

  return { ...state, snapshot: mapRankedSnapshot(rows) }
}

export async function readRankedProfile(
  database: Database,
  brawlhallaId: number,
  options: RankedProfileOptions,
): Promise<RankedPlayerProfile | null> {
  const profile = await database.sql.begin('isolation level repeatable read read only', (sql) =>
    readStoredProfile(sql, brawlhallaId, options.now),
  )

  if (!profile?.snapshot || profile.snapshot.mainLegend) {
    return profile
  }

  // asked after the snapshot transaction ends: the career module shares this pool, and holding one connection
  // while waiting for another lets a burst of profile reads exhaust it
  const careerMainLegend = await options.resolveCareerMainLegend?.(brawlhallaId)

  if (!careerMainLegend) {
    return profile
  }

  const mainLegend = { ...careerMainLegend, source: 'career' as const }

  return { ...profile, snapshot: { ...profile.snapshot, mainLegend } }
}

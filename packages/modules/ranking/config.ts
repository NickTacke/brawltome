import { parseBoundedInteger, parsePositiveInteger } from '@brawltome/foundation'
import { defaultLeaderboardIntervalMs, defaultLeaderboardPageDepth } from './domain/leaderboard-operation'
import {
  maxLeaderboardDeepCrawlIntervalMs,
  maxLeaderboardIntervalMs,
  minLeaderboardDeepCrawlIntervalMs,
  minLeaderboardIntervalMs,
} from './jobs/leaderboard-payloads'
import { maxRankingRetentionBatch, maxRankingRetentionHours, minRankingRetentionHours } from './retention'

type Env = Record<string, string | undefined>

export type LeaderboardConfig = {
  pageDepth: number
  intervalMs: number
  firstDueAt: string
}

export type RankingRetentionConfig = {
  // false pauses retention: the schedule is disabled and leftover runs complete without deleting anything
  enabled: boolean
  retentionHours: number
  maxGenerations: number
  intervalMs: number
  firstDueAt: string
}

export type LeaderboardDeepCrawlConfig = {
  // false disables the region schedules; runs already materialized still complete
  enabled: boolean
  intervalMs: number
  firstDueAt: string
  // pause after each page. pages took ~0.33 s unpaced in production, so 150 ms gives ~2 pages/s: a full 1v1 pass
  // (~5,600 pages) in ~45 minutes at roughly 600 V1 calls per 5 minutes, well under the 1800 limit
  pageDelayMs: number
  // solo 2v2 (~800 pages) and fixed 2v2 teams (~2,600 pages) run less often so an hourly 1v1 pass still fits the hour
  // on the single leaderboard slot
  soloIntervalMs: number
  teamsIntervalMs: number
}

export type RankingConfig = {
  leaderboard: LeaderboardConfig
  retention: RankingRetentionConfig
  deepCrawl: LeaderboardDeepCrawlConfig
}

function readStrictBoolean(value: string | undefined, fallback: boolean, name: string): boolean {
  if (value === undefined || value === '') {
    return fallback
  }

  if (value === 'true') {
    return true
  }

  if (value === 'false') {
    return false
  }

  throw new Error(`${name} must be true or false`)
}

function readLeaderboardConfig(env: Env): LeaderboardConfig {
  return {
    pageDepth: parsePositiveInteger(env.LEADERBOARD_PAGE_DEPTH, {
      name: 'LEADERBOARD_PAGE_DEPTH',
      fallback: defaultLeaderboardPageDepth,
      maximum: 20,
    }),
    intervalMs: parseBoundedInteger(env.LEADERBOARD_INTERVAL_MS, {
      name: 'LEADERBOARD_INTERVAL_MS',
      fallback: defaultLeaderboardIntervalMs,
      minimum: minLeaderboardIntervalMs,
      maximum: maxLeaderboardIntervalMs,
    }),
    firstDueAt: '2020-01-01T00:00:00.000Z',
  }
}

function readRetentionConfig(env: Env): RankingRetentionConfig {
  return {
    enabled: readStrictBoolean(env.RANKING_RETENTION_ENABLED, true, 'RANKING_RETENTION_ENABLED'),
    retentionHours: parseBoundedInteger(env.RANKING_RETENTION_HOURS, {
      name: 'RANKING_RETENTION_HOURS',
      fallback: 24,
      minimum: minRankingRetentionHours,
      maximum: maxRankingRetentionHours,
    }),
    maxGenerations: parseBoundedInteger(env.RANKING_RETENTION_BATCH, {
      name: 'RANKING_RETENTION_BATCH',
      fallback: 20,
      minimum: 1,
      maximum: maxRankingRetentionBatch,
    }),
    intervalMs: 15 * 60 * 1000,
    firstDueAt: '2020-01-01T00:05:00.000Z',
  }
}

function readDeepCrawlConfig(env: Env): LeaderboardDeepCrawlConfig {
  const readIntervalMs = (name: string, fallback: number) =>
    parseBoundedInteger(env[name], {
      name,
      fallback,
      minimum: minLeaderboardDeepCrawlIntervalMs,
      maximum: maxLeaderboardDeepCrawlIntervalMs,
    })

  return {
    enabled: readStrictBoolean(env.DEEP_CRAWL_ENABLED, true, 'DEEP_CRAWL_ENABLED'),
    intervalMs: readIntervalMs('DEEP_CRAWL_INTERVAL_MS', 60 * 60 * 1000),
    // hourly windows start after the first 3-hour pass; regions then stay staggered across the hour
    firstDueAt: '2026-10-07T19:30:00.000Z',
    pageDelayMs: parseBoundedInteger(env.DEEP_CRAWL_PAGE_DELAY_MS, {
      name: 'DEEP_CRAWL_PAGE_DELAY_MS',
      fallback: 150,
      minimum: 0,
      maximum: 5_000,
    }),
    soloIntervalMs: readIntervalMs('DEEP_CRAWL_SOLO_INTERVAL_MS', 3 * 60 * 60 * 1000),
    teamsIntervalMs: readIntervalMs('DEEP_CRAWL_TEAMS_INTERVAL_MS', 6 * 60 * 60 * 1000),
  }
}

export function readRankingConfig(env: Env): RankingConfig {
  return {
    leaderboard: readLeaderboardConfig(env),
    retention: readRetentionConfig(env),
    deepCrawl: readDeepCrawlConfig(env),
  }
}

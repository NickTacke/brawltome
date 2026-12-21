import type { RankedMode } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { isIntegerBetween, isOneOf, readPayloadObject } from '@brawltome/queue'
import { maxLeaderboardPageDepth } from '../domain/leaderboard-operation'

export const minLeaderboardIntervalMs = 60_000
export const maxLeaderboardIntervalMs = 24 * 60 * 60 * 1000

export type LeaderboardOperationPayload = {
  pageDepth: number
  intervalMs: number
}

export function validateLeaderboardOperationPayload(value: unknown): LeaderboardOperationPayload {
  const { pageDepth, intervalMs } = readPayloadObject(value, 'leaderboard')

  if (!isIntegerBetween(pageDepth, 1, maxLeaderboardPageDepth)) {
    throw new Error(`leaderboard pageDepth must be an integer between 1 and ${maxLeaderboardPageDepth}`)
  }

  if (!isIntegerBetween(intervalMs, minLeaderboardIntervalMs, maxLeaderboardIntervalMs)) {
    throw new Error(
      `leaderboard intervalMs must be an integer between ${minLeaderboardIntervalMs} and ${maxLeaderboardIntervalMs}`,
    )
  }

  return { pageDepth, intervalMs }
}

export const leaderboardDeepCrawlRegions = rankedRegions
export const minLeaderboardDeepCrawlIntervalMs = 60 * 60 * 1000
export const maxLeaderboardDeepCrawlIntervalMs = 24 * 60 * 60 * 1000

export type LeaderboardDeepCrawlRegion = (typeof leaderboardDeepCrawlRegions)[number]
// only the modes whose standings feed player profiles, 3v3 is not crawled
export const leaderboardDeepCrawlModes = ['1v1', 'solo2v2', '2v2'] as const satisfies readonly RankedMode[]
export type LeaderboardDeepCrawlMode = (typeof leaderboardDeepCrawlModes)[number]
// a payload without a mode is a 1v1 crawl, as the original schedules were
export type LeaderboardDeepCrawlPayload = {
  mode?: LeaderboardDeepCrawlMode
  region: LeaderboardDeepCrawlRegion
  intervalMs: number
}

export function validateLeaderboardDeepCrawlPayload(value: unknown): LeaderboardDeepCrawlPayload {
  const payload = readPayloadObject(value, 'leaderboard deep crawl')
  const { mode, region, intervalMs } = payload

  if (!isOneOf(region, leaderboardDeepCrawlRegions)) {
    throw new Error('leaderboard deep crawl region is not a regional leaderboard scope')
  }

  if (!isIntegerBetween(intervalMs, minLeaderboardDeepCrawlIntervalMs, maxLeaderboardDeepCrawlIntervalMs)) {
    throw new Error(
      `leaderboard deep crawl intervalMs must be an integer between ${minLeaderboardDeepCrawlIntervalMs} and ${maxLeaderboardDeepCrawlIntervalMs}`,
    )
  }

  if (mode === undefined) {
    assertFieldCount(payload, 2)

    return { region, intervalMs }
  }

  if (!isOneOf(mode, leaderboardDeepCrawlModes)) {
    throw new Error('leaderboard deep crawl mode must be 1v1, solo2v2, or 2v2')
  }

  assertFieldCount(payload, 3)

  return { mode, region, intervalMs }
}

function assertFieldCount(payload: Record<string, unknown>, count: number): void {
  if (Object.keys(payload).length !== count) {
    throw new Error('leaderboard deep crawl payload has unexpected fields')
  }
}

import type { JobContract } from '@brawltome/queue'
import { readAppliedLeaderboardEffects } from '../db/leaderboard-effects'
import type { LeaderboardOperationKind } from '../domain/leaderboard-operation'
import type { LeaderboardDeepCrawlPayload, LeaderboardOperationPayload } from './leaderboard-payloads'
import { validateLeaderboardDeepCrawlPayload, validateLeaderboardOperationPayload } from './leaderboard-payloads'

export function leaderboardCollectionContract(
  kind: LeaderboardOperationKind,
): JobContract<LeaderboardOperationPayload> {
  return {
    kind,
    workClasses: ['leaderboard'],
    parsePayload: validateLeaderboardOperationPayload,
    keepSucceededDays: 7,
    scheduled: true,
    readAppliedEffects: readAppliedLeaderboardEffects,
  }
}

// reads every page of one region's V1 leaderboards to keep every ranked player's standing current
export const leaderboardDeepCrawlContract: JobContract<LeaderboardDeepCrawlPayload> = {
  kind: 'leaderboard-deep-crawl',
  workClasses: ['leaderboard'],
  parsePayload: validateLeaderboardDeepCrawlPayload,
  keepSucceededDays: 7,
  scheduled: true,
  // crawls run for hours, so a window arriving mid-crawl waits instead of starting a second one
  activeScheduleKey: 'deep-crawl',
}

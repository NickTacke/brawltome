import type {
  JobContract,
  LeaderboardDeepCrawlPayload,
  LeaderboardOperationKind,
  LeaderboardOperationPayload,
} from '@brawltome/queue'
import { validateLeaderboardDeepCrawlPayload, validateLeaderboardOperationPayload } from '@brawltome/queue'

export function leaderboardCollectionContract(
  kind: LeaderboardOperationKind,
): JobContract<LeaderboardOperationPayload> {
  return {
    kind,
    workClasses: ['leaderboard'],
    parsePayload: validateLeaderboardOperationPayload,
    keepSucceededDays: 7,
    scheduled: true,
  }
}

export const leaderboardDeepCrawlContract: JobContract<LeaderboardDeepCrawlPayload> = {
  kind: 'leaderboard-deep-crawl',
  workClasses: ['leaderboard'],
  parsePayload: validateLeaderboardDeepCrawlPayload,
  keepSucceededDays: 7,
  scheduled: true,
  // crawls run for hours, so a window arriving mid-crawl waits instead of starting a second one
  activeScheduleKey: 'deep-crawl',
}

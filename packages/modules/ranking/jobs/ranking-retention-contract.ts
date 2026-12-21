import type { JobContract, RankingRetentionPayload } from '@brawltome/queue'
import { validateRankingRetentionPayload } from '@brawltome/queue'

export const rankingRetentionContract: JobContract<RankingRetentionPayload> = {
  kind: 'ranking-retention',
  workClasses: ['maintenance'],
  parsePayload: validateRankingRetentionPayload,
  keepSucceededDays: 7,
  scheduled: true,
}

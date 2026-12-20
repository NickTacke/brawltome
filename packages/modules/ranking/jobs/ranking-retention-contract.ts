import type { JobContract, RankingRetentionPayload } from '@brawltome/queue'
import { readPayloadObject, validateRankingRetentionPayload } from '@brawltome/queue'

function parseRankingRetentionPayload(value: unknown): RankingRetentionPayload {
  const payload = readPayloadObject(value, 'ranking retention') as RankingRetentionPayload

  return validateRankingRetentionPayload(payload)
}

export const rankingRetentionContract: JobContract<RankingRetentionPayload> = {
  kind: 'ranking-retention',
  workClasses: ['maintenance'],
  parsePayload: parseRankingRetentionPayload,
}

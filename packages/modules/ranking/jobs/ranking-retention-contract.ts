import type { JobContract } from '@brawltome/queue'
import { isIntegerBetween, readPayloadObject } from '@brawltome/queue'
import { maxRankingRetentionBatch, maxRankingRetentionHours, minRankingRetentionHours } from '../retention'

export type RankingRetentionPayload = {
  retentionHours: number
  maxGenerations: number
}

function validateRankingRetentionPayload(value: unknown): RankingRetentionPayload {
  const payload = readPayloadObject(value, 'ranking retention')
  const { retentionHours, maxGenerations } = payload

  if (!isIntegerBetween(retentionHours, minRankingRetentionHours, maxRankingRetentionHours)) {
    throw new Error(
      `ranking retention retentionHours must be an integer between ${minRankingRetentionHours} and ${maxRankingRetentionHours}`,
    )
  }

  if (!isIntegerBetween(maxGenerations, 1, maxRankingRetentionBatch)) {
    throw new Error(`ranking retention maxGenerations must be an integer between 1 and ${maxRankingRetentionBatch}`)
  }

  if (Object.keys(payload).length !== 2) {
    throw new Error('ranking retention payload has unexpected fields')
  }

  return { retentionHours, maxGenerations }
}

export const rankingRetentionContract: JobContract<RankingRetentionPayload> = {
  kind: 'ranking-retention',
  workClasses: ['maintenance'],
  parsePayload: validateRankingRetentionPayload,
  keepSucceededDays: 7,
  scheduled: true,
}

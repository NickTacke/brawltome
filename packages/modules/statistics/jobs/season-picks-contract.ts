import type { JobContract } from '@brawltome/queue'
import { hasOnlyFields, readPayloadObject } from '@brawltome/queue'

// every run works out for itself who is due, so it has no payload
export type SeasonPicksPayload = Record<string, never>

function parseSeasonPicksPayload(value: unknown): SeasonPicksPayload {
  if (!hasOnlyFields(readPayloadObject(value, 'season picks'), [])) {
    throw new Error('season picks payload must be empty')
  }

  return {}
}

export const seasonPicksContract: JobContract<SeasonPicksPayload> = {
  kind: 'season-picks',
  workClasses: ['global-statistics'],
  parsePayload: parseSeasonPicksPayload,
  keepSucceededDays: 7,
  scheduled: true,
  activeScheduleKey: 'season-picks',
}

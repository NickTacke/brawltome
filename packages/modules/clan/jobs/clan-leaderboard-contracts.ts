import type { JobContract } from '@brawltome/queue'
import { hasOnlyFields, readPayloadObject } from '@brawltome/queue'

// every run works out for itself what to read, so neither job has a payload
export type ClanLeaderboardPayload = Record<string, never>

function parseClanLeaderboardPayload(value: unknown): ClanLeaderboardPayload {
  if (!hasOnlyFields(readPayloadObject(value, 'clan leaderboard'), [])) {
    throw new Error('clan leaderboard payload must be empty')
  }

  return {}
}

export const clanLeaderboardContract: JobContract<ClanLeaderboardPayload> = {
  kind: 'clan-leaderboard',
  workClasses: ['maintenance'],
  parsePayload: parseClanLeaderboardPayload,
  keepSucceededDays: 7,
  scheduled: true,
  activeScheduleKey: 'clan-leaderboard',
}

export const clanLeaderboardRefreshContract: JobContract<ClanLeaderboardPayload> = {
  kind: 'clan-leaderboard-refresh',
  workClasses: ['maintenance'],
  parsePayload: parseClanLeaderboardPayload,
  keepSucceededDays: 7,
  scheduled: true,
  activeScheduleKey: 'clan-leaderboard-refresh',
}

import type { JobContract } from '@brawltome/queue'
import { hasOnlyFields, isPositive32BitInteger, readPayloadObject } from '@brawltome/queue'

export type PlayerNameVerificationPayload = { brawlhallaId: number; playerName: string }

function parsePlayerNameVerificationPayload(value: unknown): PlayerNameVerificationPayload {
  const payload = readPayloadObject(value, 'player name verification')
  const { brawlhallaId, playerName } = payload

  if (!isPositive32BitInteger(brawlhallaId)) {
    throw new Error('player name verification brawlhallaId must be a positive 32-bit integer')
  }

  if (typeof playerName !== 'string' || playerName.length === 0) {
    throw new Error('player name verification playerName must be a non-empty string')
  }

  if (!hasOnlyFields(payload, ['brawlhallaId', 'playerName'])) {
    throw new Error('player name verification payload has unexpected fields')
  }

  return { brawlhallaId, playerName }
}

export const playerNameVerificationContract: JobContract<PlayerNameVerificationPayload> = {
  kind: 'player-name-verification',
  workClasses: ['maintenance'],
  parsePayload: parsePlayerNameVerificationPayload,
  keepSucceededDays: 7,
}

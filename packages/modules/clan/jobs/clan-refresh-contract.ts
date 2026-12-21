import type { JobContract } from '@brawltome/queue'
import { isPositiveInteger, isSectionList, readPayloadObject } from '@brawltome/queue'
import type { ClanRefreshSection } from '../domain/refresh-section'
import { clanRefreshSections } from '../domain/refresh-section'

export type ClanRefreshPayload = {
  clanId: number
  staleSections: ClanRefreshSection[]
}

function parseClanRefreshPayload(value: unknown): ClanRefreshPayload {
  const payload = readPayloadObject(value, 'clan refresh')

  if (!isPositiveInteger(payload.clanId)) {
    throw new Error('clan refresh clanId must be a positive integer')
  }

  if (!isSectionList(payload.staleSections, clanRefreshSections)) {
    throw new Error('clan refresh staleSections must list profile or roster')
  }

  return { clanId: payload.clanId, staleSections: payload.staleSections }
}

export const clanRefreshContract: JobContract<ClanRefreshPayload> = {
  kind: 'clan-refresh',
  workClasses: ['interactive'],
  parsePayload: parseClanRefreshPayload,
  keepSucceededDays: 7,
  reservesAdmission: true,
}

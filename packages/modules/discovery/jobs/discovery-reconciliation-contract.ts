import type { JobContract } from '@brawltome/queue'
import { hasOnlyFields, readPayloadObject } from '@brawltome/queue'
import type { ProjectionOwner } from '../domain/model'

export type ReconciliationPayload = { owner: ProjectionOwner }

function parseReconciliationPayload(value: unknown): ReconciliationPayload {
  const payload = readPayloadObject(value, 'discovery reconciliation')

  if (payload.owner !== 'player' && payload.owner !== 'clan') {
    throw new Error('discovery reconciliation owner is invalid')
  }

  if (!hasOnlyFields(payload, ['owner'])) {
    throw new Error('discovery reconciliation payload has unexpected fields')
  }

  return { owner: payload.owner }
}

export const discoveryReconciliationContract: JobContract<ReconciliationPayload> = {
  kind: 'discovery-reconciliation',
  workClasses: ['projection'],
  parsePayload: parseReconciliationPayload,
  keepSucceededDays: 7,
}

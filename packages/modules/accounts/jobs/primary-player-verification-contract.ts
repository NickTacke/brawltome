import type { JobContract } from '@brawltome/queue'
import { readPayloadObject } from '@brawltome/queue'

export type ProofEffectPayload = { value: string }

export function parseProofEffectPayload(value: unknown): ProofEffectPayload {
  const payload = readPayloadObject(value, 'proof')

  if (typeof payload.value !== 'string') {
    throw new Error('proof value must be a string')
  }

  return { value: payload.value }
}

export const primaryPlayerVerificationContract: JobContract<ProofEffectPayload> = {
  kind: 'primary-player-verification',
  workClasses: ['interactive'],
  parsePayload: parseProofEffectPayload,
}

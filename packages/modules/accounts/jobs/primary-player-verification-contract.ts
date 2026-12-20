import type { JobContract, ProofEffectPayload } from '@brawltome/queue'
import { parseProofEffectPayload } from '@brawltome/queue'

export const primaryPlayerVerificationContract: JobContract<ProofEffectPayload> = {
  kind: 'primary-player-verification',
  workClasses: ['interactive'],
  parsePayload: parseProofEffectPayload,
}

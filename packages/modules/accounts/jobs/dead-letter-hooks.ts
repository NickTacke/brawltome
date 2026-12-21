import type { DeadLetterHooks, EffectDescriber } from '@brawltome/queue'
import { readProofEffects } from '../db/proof-effects'

const describeProofEffects: EffectDescriber = async (transaction, effectOperationId) => ({
  proofEffects: await readProofEffects(transaction, effectOperationId),
})

export const accountsDeadLetterHooks: DeadLetterHooks = {
  replayGuards: new Map(),
  describeEffects: new Map([['primary-player-verification', describeProofEffects]]),
}

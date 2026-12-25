import type { Transaction } from '@brawltome/foundation'
import type { OwnerEffects } from '../model'

// interactive section rows are the queue's own table, so it reads them for every kind itself
export type EffectDescriber = (transaction: Transaction, effectOperationId: string) => Promise<OwnerEffects>

// a kind with no describer lists no effects
export type DeadLetterHooks = {
  describeEffects: Map<string, EffectDescriber>
}

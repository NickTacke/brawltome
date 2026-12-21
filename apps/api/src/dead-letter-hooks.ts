import { accountsDeadLetterHooks } from '@brawltome/accounts/dead-letter-hooks'
import type { DeadLetterHooks, DeadLetterInspection } from '@brawltome/queue'
import { rankingDeadLetterHooks } from '@brawltome/ranking/dead-letter-hooks'
import { statisticsDeadLetterHooks } from '@brawltome/statistics/dead-letter-hooks'

// each owner's narrow entry, not its package root: the operator CLI must not load the API server's dependencies
const ownerHooks = [accountsDeadLetterHooks, rankingDeadLetterHooks, statisticsDeadLetterHooks]

// a describer's field missing here would print after every other field, so the layout refuses it
const ownerEffectFields = new Set([
  'proofEffects',
  'leaderboardEffects',
  'statisticsEffects',
  'statisticsPublicationEffects',
])

export function createDeadLetterHooks(): DeadLetterHooks {
  return {
    replayGuards: new Map(ownerHooks.flatMap((hooks) => [...hooks.replayGuards])),
    describeEffects: new Map(ownerHooks.flatMap((hooks) => [...hooks.describeEffects])),
  }
}

export function toOperatorInspection(inspection: DeadLetterInspection) {
  const { operation, attempts, interactiveEffects, ownerEffects, schedule, auditActions } = inspection

  const unknownFields = Object.keys(ownerEffects).filter((field) => !ownerEffectFields.has(field))

  if (unknownFields.length > 0) {
    throw new Error(
      `lay out dead letter ${operation.operationId} (${operation.kind}): unknown effect fields ${unknownFields.join(', ')}`,
    )
  }

  return {
    operation,
    attempts,
    proofEffects: ownerEffects.proofEffects ?? [],
    interactiveEffects,
    leaderboardEffects: ownerEffects.leaderboardEffects ?? [],
    statisticsEffects: ownerEffects.statisticsEffects ?? [],
    statisticsPublicationEffects: ownerEffects.statisticsPublicationEffects ?? [],
    schedule,
    auditActions,
  }
}

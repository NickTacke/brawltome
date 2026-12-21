import { accountsDeadLetterHooks } from '@brawltome/accounts/dead-letter-hooks'
import type { DeadLetterHooks, DeadLetterInspection } from '@brawltome/queue'
import { rankingDeadLetterHooks } from '@brawltome/ranking/dead-letter-hooks'
import { statisticsDeadLetterHooks } from '@brawltome/statistics/dead-letter-hooks'

// each owner's narrow entry, not its package root: the operator CLI must not load the API server's dependencies
const ownerHooks = [accountsDeadLetterHooks, rankingDeadLetterHooks, statisticsDeadLetterHooks]

// an inspection always has these fields, in this order; a field no one fills stays empty
const noEffects = {
  proofEffects: [],
  interactiveEffects: [],
  leaderboardEffects: [],
  statisticsEffects: [],
  statisticsPublicationEffects: [],
}

export function createDeadLetterHooks(): DeadLetterHooks {
  return {
    replayGuards: new Map(ownerHooks.flatMap((hooks) => [...hooks.replayGuards])),
    describeEffects: new Map(ownerHooks.flatMap((hooks) => [...hooks.describeEffects])),
  }
}

export function toOperatorInspection(inspection: DeadLetterInspection) {
  const { operation, attempts, interactiveEffects, ownerEffects, schedule, auditActions } = inspection

  // the queue's section rows go after the owners', so an owner's rows can never replace them
  return { operation, attempts, ...noEffects, ...ownerEffects, interactiveEffects, schedule, auditActions }
}

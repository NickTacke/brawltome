// the rules an exercise can have. each is a judge that looks at what happened in the game, never at which buttons were
// pressed, so another road to the same result counts
import type { Judge } from './judge'
import { judgeBack } from './judge-back'
import { judgeCaught } from './judge-caught'
import { judgePunished } from './judge-punished'

export type RuleName = 'back on the stage' | 'hit during their signature' | 'hit after their dodge'

const judges: Record<RuleName, () => Judge> = {
  'back on the stage': judgeBack,
  'hit during their signature': judgePunished,
  'hit after their dodge': judgeCaught,
}

export const isRule = (name: unknown): name is RuleName => typeof name === 'string' && Object.hasOwn(judges, name)

export const createJudge = (rule: RuleName): Judge => judges[rule]()

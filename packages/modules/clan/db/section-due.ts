import { and, gte, isNull, lt, or, sql } from 'drizzle-orm'
import type { profileState, rosterState } from './tables'
import { clans } from './tables'

export type SectionRestRules = {
  // a section checked after this rests, whether the check succeeded or not
  restedBefore: Date
  // a section that last answered before this is taken for broken and rests longer. so is one that never answered, once
  // the clan has been known since before this
  brokenBefore: Date
  brokenRestedBefore: Date
  // a section of a newer clan that never answered
  unansweredRestedBefore: Date
}

type SectionState = typeof profileState | typeof rosterState

export function isSectionDue(state: SectionState, staleBefore: Date, rules: SectionRestRules) {
  const { restedBefore, brokenBefore, brokenRestedBefore, unansweredRestedBefore } = rules
  const isStale = or(isNull(state.lastSuccessAt), lt(state.lastSuccessAt, staleBefore))
  const answeredLately = gte(state.lastSuccessAt, brokenBefore)
  const isUnansweredNewClan = and(isNull(state.lastSuccessAt), gte(clans.createdAt, brokenBefore))

  const isRested = or(
    isNull(state.checkedAt),
    lt(state.checkedAt, brokenRestedBefore),
    and(isUnansweredNewClan, lt(state.checkedAt, unansweredRestedBefore)),
    and(answeredLately, lt(state.checkedAt, restedBefore)),
  )

  // null for a section that never answered and still rests
  return sql<boolean | null>`(${and(isStale, isRested)})`
}

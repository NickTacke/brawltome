import type { JobContract, WorkClass } from '@brawltome/queue'
import { isPositiveInteger, isSectionList, readPayloadObject } from '@brawltome/queue'

export type PlayerRefreshSection = 'ranked' | 'stats'

// background refreshes that keep recently viewed players fresh; they share the primary-monitoring work class but
// belong to no account assignment
export const recentlyViewedCohort = 'recently-viewed'

// background refreshes that keep the ranked profiles of high-rated leaderboard players fresh. they fetch the ranked
// section only, one V0 call each, and share the primary-monitoring work class like the recently viewed cohort
export const rankedCoverageCohort = 'ranked-coverage'

export type InteractivePlayerRefreshPayload = {
  brawlhallaId: number
  staleSections: PlayerRefreshSection[]
  // set on an account's Primary refresh; such a refresh stops once its assignment ends
  assignmentId?: string
  cohort?: string
}

export const playerRefreshSections: readonly PlayerRefreshSection[] = ['ranked', 'stats']

// coverage keeps leaderboard players' ranked data fresh, so it fetches the ranked section alone: one V0 call, not two
function assertCoveragePayload(payload: Record<string, unknown>, sections: readonly PlayerRefreshSection[]): void {
  if (sections.length !== 1 || sections[0] !== 'ranked') {
    throw new Error('ranked coverage refresh must cover the ranked section only')
  }

  if (Object.hasOwn(payload, 'assignmentId')) {
    throw new Error('ranked coverage refresh belongs to no assignment')
  }
}

function assertMonitoringPayload(payload: Record<string, unknown>, sections: readonly PlayerRefreshSection[]): void {
  if (payload.cohort === rankedCoverageCohort) {
    assertCoveragePayload(payload, sections)

    return
  }

  const [firstSection, secondSection] = sections

  if (firstSection !== 'ranked' || secondSection !== 'stats') {
    throw new Error('primary monitoring refresh must cover ranked and stats, in that order')
  }

  if (typeof payload.assignmentId === 'string') {
    return
  }

  if (payload.cohort === recentlyViewedCohort && !Object.hasOwn(payload, 'assignmentId')) {
    return
  }

  throw new Error('primary monitoring refresh needs an assignmentId or the recently viewed cohort')
}

function readOptionalText(payload: Record<string, unknown>, field: 'assignmentId' | 'cohort'): string | undefined {
  const value = payload[field]

  if (value !== undefined && typeof value !== 'string') {
    throw new Error(`player refresh ${field} must be a string`)
  }

  return value
}

function parseInteractivePlayerRefreshPayload(value: unknown, workClass: WorkClass): InteractivePlayerRefreshPayload {
  const payload = readPayloadObject(value, 'player refresh')
  const { brawlhallaId, staleSections } = payload

  if (!isPositiveInteger(brawlhallaId)) {
    throw new Error('player refresh brawlhallaId must be a positive integer')
  }

  if (!isSectionList(staleSections, playerRefreshSections)) {
    throw new Error('player refresh staleSections must list ranked or stats')
  }

  if (workClass === 'primary-monitoring') {
    assertMonitoringPayload(payload, staleSections)
  }

  const refresh: InteractivePlayerRefreshPayload = { brawlhallaId, staleSections }
  const assignmentId = readOptionalText(payload, 'assignmentId')
  const cohort = readOptionalText(payload, 'cohort')

  if (assignmentId !== undefined) {
    refresh.assignmentId = assignmentId
  }

  if (cohort !== undefined) {
    refresh.cohort = cohort
  }

  return refresh
}

export const interactivePlayerRefreshContract: JobContract<InteractivePlayerRefreshPayload> = {
  kind: 'interactive-player-refresh',
  workClasses: ['interactive', 'primary-monitoring'],
  parsePayload: parseInteractivePlayerRefreshPayload,
  keepSucceededDays: 30,
  reservesAdmission: true,
  scheduled: true,
  cohorts: [recentlyViewedCohort, rankedCoverageCohort],
  satisfiedBySections: playerRefreshSections,
}

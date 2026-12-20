import type { JobContract, WorkClass } from '@brawltome/queue'
import {
  isPositiveInteger,
  isSectionList,
  rankedCoverageCohort,
  readPayloadObject,
  recentlyViewedCohort,
} from '@brawltome/queue'

export type PlayerRefreshSection = 'ranked' | 'stats'

export type InteractivePlayerRefreshPayload = {
  brawlhallaId: number
  staleSections: PlayerRefreshSection[]
  // set on an account's Primary refresh; such a refresh stops once its assignment ends
  assignmentId?: string
  cohort?: string
}

const playerRefreshSections: readonly PlayerRefreshSection[] = ['ranked', 'stats']

// coverage keeps leaderboard players' ranked data fresh, so it fetches the ranked section alone: one V0 call, not two
function assertCoveragePayload(payload: Record<string, unknown>): void {
  const sections = payload.staleSections as string[]

  if (sections.length !== 1 || sections[0] !== 'ranked') {
    throw new Error('ranked coverage refresh must cover the ranked section only')
  }

  if (Object.hasOwn(payload, 'assignmentId')) {
    throw new Error('ranked coverage refresh belongs to no assignment')
  }
}

function assertMonitoringPayload(payload: Record<string, unknown>): void {
  if (payload.cohort === rankedCoverageCohort) {
    assertCoveragePayload(payload)

    return
  }

  const [firstSection, secondSection] = payload.staleSections as string[]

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

function parseInteractivePlayerRefreshPayload(value: unknown, workClass: WorkClass): InteractivePlayerRefreshPayload {
  const payload = readPayloadObject(value, 'player refresh')

  if (!isPositiveInteger(payload.brawlhallaId)) {
    throw new Error('player refresh brawlhallaId must be a positive integer')
  }

  if (!isSectionList(payload.staleSections, playerRefreshSections)) {
    throw new Error('player refresh staleSections must list ranked or stats')
  }

  if (workClass === 'primary-monitoring') {
    assertMonitoringPayload(payload)
  }

  return value as InteractivePlayerRefreshPayload
}

export const interactivePlayerRefreshContract: JobContract<InteractivePlayerRefreshPayload> = {
  kind: 'interactive-player-refresh',
  workClasses: ['interactive', 'primary-monitoring'],
  parsePayload: parseInteractivePlayerRefreshPayload,
}

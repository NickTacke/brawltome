import { createHash } from 'node:crypto'
import type { CurrentOneVsOneBracket } from '@brawltome/game-data'
import { currentOneVsOneBracket } from '@brawltome/game-data'
import { rankedRegions } from '@brawltome/game-data/ranked'

export const LAUNCH_COHORT_REGION = 'EU' as const
export const LAUNCH_COHORT_BRACKET = 'Diamond+' as const
export const LAUNCH_COHORT_CAP = 750
export const LAUNCH_COHORT_MINIMUM_EVIDENCE_PLAYERS = 125
export const LAUNCH_COHORT_METHODOLOGY_VERSION = 'eu-diamond-tracer-v1'
export const FULL_LAUNCH_COHORT_METHODOLOGY_VERSION = 'full-launch-cohort-v2'
// half of the 18 cells, which always spans at least five regions; fewer would not describe "all regions" honestly
export const LAUNCH_COHORT_MINIMUM_COVERED_CELLS = 9
export const launchCohortRegions = rankedRegions
export const launchCohortBrackets = ['Platinum', 'Diamond+'] as const satisfies readonly CurrentOneVsOneBracket[]
export const LAUNCH_COHORT_SOURCE_QUOTA_UNITS = 150
export const LAUNCH_COHORT_SOURCE_QUOTA_WINDOW_SECONDS = 15 * 60
export const LAUNCH_COHORT_REQUESTS_PER_PLAYER = 2
export const LAUNCH_COHORT_MAX_ATTEMPTS_PER_REQUEST = 3
export const LAUNCH_COHORT_OBSERVATION_WINDOW_SECONDS = 7 * 24 * 60 * 60
// under the weekly publication promise, so a collection that runs a little slow does not show up as overdue
export const LAUNCH_COHORT_GENERATION_INTERVAL_SECONDS = 6 * 24 * 60 * 60
// a generation with too few cells stores no members, so checking again daily costs a few rows
export const LAUNCH_COHORT_INSUFFICIENT_RETRY_SECONDS = 24 * 60 * 60

export type LaunchCohortRegion = (typeof launchCohortRegions)[number]
export type LaunchCohortBracket = (typeof launchCohortBrackets)[number]

export type CohortCandidateSnapshot = {
  snapshotId: string
  generationId: string
  observedAt: string
  region: LaunchCohortRegion
  mode: '1v1'
  candidates: Array<{ brawlhallaId: number; rating: number }>
}

export type SelectedCohortMember = {
  brawlhallaId: number
  sourceRating: number
  ordinal: number
  selectionHash: string
}

export type SelectedLaunchCohort = {
  methodologyVersion: string
  source: Omit<CohortCandidateSnapshot, 'candidates'>
  region: LaunchCohortRegion
  bracket: LaunchCohortBracket
  cap: typeof LAUNCH_COHORT_CAP
  minimumEvidencePlayers: typeof LAUNCH_COHORT_MINIMUM_EVIDENCE_PLAYERS
  eligiblePlayers: number
  selectedPlayers: number
  state: 'ready' | 'insufficient-evidence'
  members: SelectedCohortMember[]
}

export type LaunchCohortCapacityEnvelope = {
  sourceDomain: 'brawlhalla-v1'
  quotaUnitsPerWindow: typeof LAUNCH_COHORT_SOURCE_QUOTA_UNITS
  quotaWindowSeconds: typeof LAUNCH_COHORT_SOURCE_QUOTA_WINDOW_SECONDS
  requestsPerPlayer: typeof LAUNCH_COHORT_REQUESTS_PER_PLAYER
  maxAttemptsPerRequest: typeof LAUNCH_COHORT_MAX_ATTEMPTS_PER_REQUEST
  plannedRequests: number
  maximumSourceAttempts: number
  minimumCapacitySeconds: number
  observationWindowSeconds: typeof LAUNCH_COHORT_OBSERVATION_WINDOW_SECONDS
}

export type SelectedFullLaunchCohort = {
  methodologyVersion: string
  sourceGenerationId: string
  sourceObservedAt: string
  cells: SelectedLaunchCohort[]
  selectedPlayers: number
  state: 'ready' | 'insufficient-evidence'
  capacityEnvelope: LaunchCohortCapacityEnvelope
}

export type LaunchGenerationPace = {
  methodologyVersion: string
  state: 'ready' | 'insufficient-evidence'
  startedAt: Date
}

export function isLaunchGenerationDue(latest: LaunchGenerationPace, now: Date): boolean {
  if (latest.methodologyVersion !== FULL_LAUNCH_COHORT_METHODOLOGY_VERSION) {
    return true
  }

  const waitSeconds =
    latest.state === 'ready' ? LAUNCH_COHORT_GENERATION_INTERVAL_SECONDS : LAUNCH_COHORT_INSUFFICIENT_RETRY_SECONDS

  return now.getTime() >= latest.startedAt.getTime() + waitSeconds * 1_000
}

export type LaunchGenerationDecisionState = LaunchGenerationPace & {
  decisionCount: number
  observationWindowEndsAt: Date
}

// a generation missing a publication decision holds its place only for its window: a dead-lettered publication must
// not stop new generations for good, and the window still limits replacements to one a week
export function canReplaceLaunchGeneration(latest: LaunchGenerationDecisionState, now: Date): boolean {
  if (latest.decisionCount >= 2) {
    return isLaunchGenerationDue(latest, now)
  }

  return now.getTime() >= latest.observationWindowEndsAt.getTime()
}

function selectionHash(methodologyVersion: string, brawlhallaId: number): string {
  return createHash('sha256').update(methodologyVersion).update('\0').update(String(brawlhallaId)).digest('hex')
}

function validateMethodologyVersion(methodologyVersion: string): void {
  if (!methodologyVersion || methodologyVersion.includes('\0')) {
    throw new Error('methodology version must be non-empty and cannot contain NUL')
  }
}

function candidateRatings(snapshot: CohortCandidateSnapshot): Map<number, number> {
  const ratings = new Map<number, number>()

  for (const candidate of snapshot.candidates) {
    if (!Number.isSafeInteger(candidate.brawlhallaId) || candidate.brawlhallaId <= 0) {
      throw new Error('candidate brawlhallaId must be a positive safe integer')
    }

    if (!Number.isSafeInteger(candidate.rating) || candidate.rating < 0) {
      throw new Error('candidate rating must be a non-negative safe integer')
    }

    const previous = ratings.get(candidate.brawlhallaId)

    if (previous !== undefined && previous !== candidate.rating) {
      throw new Error(`candidate ${candidate.brawlhallaId} has conflicting ratings`)
    }

    ratings.set(candidate.brawlhallaId, candidate.rating)
  }

  return ratings
}

export function selectLaunchCohortCell(
  snapshot: CohortCandidateSnapshot,
  bracket: LaunchCohortBracket,
  methodologyVersion = FULL_LAUNCH_COHORT_METHODOLOGY_VERSION,
): SelectedLaunchCohort {
  if (!launchCohortRegions.includes(snapshot.region) || snapshot.mode !== '1v1') {
    throw new Error('launch cohort source must be a supported regional 1v1 snapshot')
  }

  if (!launchCohortBrackets.includes(bracket)) {
    throw new Error('launch cohort bracket is unsupported')
  }

  validateMethodologyVersion(methodologyVersion)

  const eligible = new Map(
    [...candidateRatings(snapshot)].filter(([, rating]) => currentOneVsOneBracket(rating) === bracket),
  )

  const members = Array.from(eligible, ([brawlhallaId, sourceRating]) => ({
    brawlhallaId,
    sourceRating,
    selectionHash: selectionHash(methodologyVersion, brawlhallaId),
  }))
    .sort((left, right) => {
      if (left.selectionHash < right.selectionHash) {
        return -1
      }

      if (left.selectionHash > right.selectionHash) {
        return 1
      }

      return left.brawlhallaId - right.brawlhallaId
    })
    .slice(0, LAUNCH_COHORT_CAP)
    .map((member, index) => ({ ...member, ordinal: index + 1 }))

  return {
    methodologyVersion,
    source: {
      snapshotId: snapshot.snapshotId,
      generationId: snapshot.generationId,
      observedAt: snapshot.observedAt,
      region: snapshot.region,
      mode: snapshot.mode,
    },
    region: snapshot.region,
    bracket,
    cap: LAUNCH_COHORT_CAP,
    minimumEvidencePlayers: LAUNCH_COHORT_MINIMUM_EVIDENCE_PLAYERS,
    eligiblePlayers: eligible.size,
    selectedPlayers: members.length,
    state: members.length >= LAUNCH_COHORT_MINIMUM_EVIDENCE_PLAYERS ? 'ready' : 'insufficient-evidence',
    members,
  }
}

export function selectLaunchCohort(
  snapshot: CohortCandidateSnapshot,
  methodologyVersion = LAUNCH_COHORT_METHODOLOGY_VERSION,
): SelectedLaunchCohort {
  if (snapshot.region !== LAUNCH_COHORT_REGION || snapshot.mode !== '1v1') {
    throw new Error('launch cohort source must be the EU 1v1 snapshot')
  }

  return selectLaunchCohortCell(snapshot, LAUNCH_COHORT_BRACKET, methodologyVersion)
}

type RegionalSnapshots = {
  byRegion: Map<LaunchCohortRegion, CohortCandidateSnapshot>
  generationId: string
  observedAt: string
}

function readRegionalSnapshots(snapshots: readonly CohortCandidateSnapshot[]): RegionalSnapshots {
  if (snapshots.length !== launchCohortRegions.length) {
    throw new Error('full launch cohort requires exactly nine regional snapshots')
  }

  const byRegion = new Map(snapshots.map((snapshot) => [snapshot.region, snapshot]))

  if (byRegion.size !== launchCohortRegions.length || launchCohortRegions.some((region) => !byRegion.has(region))) {
    throw new Error('full launch cohort requires exactly one snapshot per launch region')
  }

  // utc timestamps in one format sort by time, so the smallest is the oldest region's
  const [oldestObservedAt] = snapshots.map(({ observedAt }) => observedAt).sort()

  return { byRegion, generationId: launchSourceGenerationId(snapshots), observedAt: oldestObservedAt }
}

type RegionalGeneration = { region: LaunchCohortRegion; generationId: string }

/**
 * Names the launch source by the Ranking generations of all nine regions. Ranking publishes each region as its own
 * generation, so the source is a new one as soon as any region publishes. Boards that share one generation keep that
 * generation's id, so sources recorded before regions published apart still match.
 */
export function launchSourceGenerationId(regions: readonly RegionalGeneration[]): string {
  const generationIds = new Set(regions.map(({ generationId }) => generationId))
  const [onlyGenerationId] = generationIds

  if (generationIds.size === 1 && onlyGenerationId) {
    return onlyGenerationId
  }

  const generationIdsByRegion = new Map(regions.map(({ region, generationId }) => [region, generationId]))
  const key = launchCohortRegions.map((region) => `${region}=${generationIdsByRegion.get(region) ?? ''}`).join('\n')
  const hex = createHash('sha256').update(key).digest('hex')
  // the version 5 and variant bits keep it a valid uuid for the column and the API contract
  const variant = ((Number.parseInt(hex[16] ?? '0', 16) & 0x3) | 0x8).toString(16)

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

// the cell stays on record with its eligible count, but no members are kept for a cell that will not be collected
function excludeCell(cell: SelectedLaunchCohort): SelectedLaunchCohort {
  return { ...cell, selectedPlayers: 0, state: 'insufficient-evidence', members: [] }
}

function launchCapacityEnvelope(selectedPlayers: number): LaunchCohortCapacityEnvelope {
  const plannedRequests = selectedPlayers * LAUNCH_COHORT_REQUESTS_PER_PLAYER
  const maximumSourceAttempts = plannedRequests * LAUNCH_COHORT_MAX_ATTEMPTS_PER_REQUEST

  return {
    sourceDomain: 'brawlhalla-v1',
    quotaUnitsPerWindow: LAUNCH_COHORT_SOURCE_QUOTA_UNITS,
    quotaWindowSeconds: LAUNCH_COHORT_SOURCE_QUOTA_WINDOW_SECONDS,
    requestsPerPlayer: LAUNCH_COHORT_REQUESTS_PER_PLAYER,
    maxAttemptsPerRequest: LAUNCH_COHORT_MAX_ATTEMPTS_PER_REQUEST,
    plannedRequests,
    maximumSourceAttempts,
    minimumCapacitySeconds:
      Math.ceil(maximumSourceAttempts / LAUNCH_COHORT_SOURCE_QUOTA_UNITS) * LAUNCH_COHORT_SOURCE_QUOTA_WINDOW_SECONDS,
    observationWindowSeconds: LAUNCH_COHORT_OBSERVATION_WINDOW_SECONDS,
  }
}

export function selectFullLaunchCohort(
  snapshots: readonly CohortCandidateSnapshot[],
  methodologyVersion = FULL_LAUNCH_COHORT_METHODOLOGY_VERSION,
): SelectedFullLaunchCohort {
  validateMethodologyVersion(methodologyVersion)
  const { byRegion, generationId, observedAt } = readRegionalSnapshots(snapshots)

  const evaluatedCells = launchCohortRegions.flatMap((region) => {
    const snapshot = byRegion.get(region)

    if (!snapshot) {
      throw new Error(`missing launch cohort region ${region}`)
    }

    return launchCohortBrackets.map((bracket) => selectLaunchCohortCell(snapshot, bracket, methodologyVersion))
  })

  const coveredCellCount = evaluatedCells.filter(({ state }) => state === 'ready').length
  const hasEnoughCells = coveredCellCount >= LAUNCH_COHORT_MINIMUM_COVERED_CELLS
  const cells = evaluatedCells.map((cell) => (hasEnoughCells && cell.state === 'ready' ? cell : excludeCell(cell)))
  const selectedPlayers = cells.reduce((total, cell) => total + cell.selectedPlayers, 0)

  return {
    methodologyVersion,
    sourceGenerationId: generationId,
    sourceObservedAt: observedAt,
    cells,
    selectedPlayers,
    state: hasEnoughCells ? 'ready' : 'insufficient-evidence',
    capacityEnvelope: launchCapacityEnvelope(selectedPlayers),
  }
}

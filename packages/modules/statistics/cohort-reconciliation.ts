import type { CohortCandidateSnapshot, LaunchCohortRegion } from './cohort'
import { launchCohortRegions, launchSourceGenerationId } from './cohort'
import type { StatisticsTracer } from './index'
import type { StatisticsReservations } from './jobs/statistics-reservations'

// the published ranking boards a launch cohort is drawn from; the app fills this with ranking's leaderboard reads
export type CohortBoardIdentity =
  | { type: 'one-vs-one-player'; player: { brawlhallaId: number } }
  | { type: 'fixed-two-vs-two-team' }
  | { type: 'solo-two-vs-two-player' }
  | { type: 'three-vs-three-player' }

export type CohortBoardPage =
  | { status: 'unavailable' }
  | {
      status: 'fresh' | 'stale'
      snapshotId: string
      generationId: string
      mode: string
      region: string
      observedAt: string
      page: number
      pageSize: number
      hasMore: boolean
      entries: ReadonlyArray<{ rating: number; identity: CohortBoardIdentity }>
    }

export type CohortBoards = {
  getLeaderboard(input: {
    mode: '1v1'
    region: LaunchCohortRegion
    page: number
    pageSize: number
    snapshotId?: string
  }): Promise<CohortBoardPage>
}

// two minutes of work at one call per 6 seconds. it outlasts the gap between ticks and stays far under the 15 minutes
// the oldest-runnable alert allows, so that alert keeps meaning something while a collection runs for a day
export const MAX_QUEUED_STATISTICS_COLLECTIONS = 20

export async function loadLaunchCohortCandidates(
  boards: CohortBoards,
  region: LaunchCohortRegion = 'EU',
): Promise<CohortCandidateSnapshot | null> {
  const first = await boards.getLeaderboard({ mode: '1v1', region, page: 1, pageSize: 100 })

  if (first.status === 'unavailable') {
    return null
  }

  if (first.mode !== '1v1' || first.region !== region) {
    throw new Error(`Statistics cohort requires the ${region} 1v1 Ranking snapshot`)
  }

  const candidates: CohortCandidateSnapshot['candidates'] = []
  let page = first

  for (;;) {
    if (
      page.snapshotId !== first.snapshotId ||
      page.generationId !== first.generationId ||
      page.region !== region ||
      page.mode !== '1v1'
    ) {
      throw new Error('Statistics leaderboard pagination crossed immutable generation identity')
    }

    for (const entry of page.entries) {
      if (entry.identity.type !== 'one-vs-one-player') {
        throw new Error('Statistics 1v1 snapshot contains a non-player identity')
      }

      candidates.push({ brawlhallaId: entry.identity.player.brawlhallaId, rating: entry.rating })
    }

    if (!page.hasMore) {
      break
    }

    const next = await boards.getLeaderboard({
      mode: '1v1',
      region,
      page: page.page + 1,
      pageSize: page.pageSize,
      snapshotId: first.snapshotId,
    })

    if (next.status === 'unavailable') {
      throw new Error('pinned Statistics leaderboard snapshot disappeared')
    }

    page = next
  }

  return {
    snapshotId: first.snapshotId,
    generationId: first.generationId,
    observedAt: first.observedAt,
    region,
    mode: '1v1',
    candidates,
  }
}

export async function loadFullLaunchCohortCandidates(boards: CohortBoards): Promise<CohortCandidateSnapshot[] | null> {
  const snapshots = await Promise.all(launchCohortRegions.map((region) => loadLaunchCohortCandidates(boards, region)))

  const loadedSnapshots = snapshots.filter((snapshot) => snapshot !== null)

  return loadedSnapshots.length === snapshots.length ? loadedSnapshots : null
}

// a full candidate load pages through every launch region's 1v1 leaderboard (~900 queries). reconciliation runs on
// every worker tick, so it reads one row per region first and only reloads when a region published a new generation
async function launchSourceMayHaveChanged(
  boards: CohortBoards,
  sourceGenerationId: string | undefined,
): Promise<boolean> {
  const heads = await Promise.all(
    launchCohortRegions.map(async (region) => ({
      region,
      head: await boards.getLeaderboard({ mode: '1v1', region, page: 1, pageSize: 1 }),
    })),
  )

  // matches the full load: an unavailable region leaves nothing to reconcile
  if (heads.some(({ head }) => head.status === 'unavailable')) {
    return false
  }

  const regions = heads.flatMap(({ region, head }) =>
    head.status === 'unavailable' ? [] : [{ region, generationId: head.generationId }],
  )

  return launchSourceGenerationId(regions) !== sourceGenerationId
}

export async function reconcileStatisticsCohort(
  statistics: StatisticsTracer,
  reservations: StatisticsReservations,
  boards: CohortBoards,
): Promise<number> {
  let reconciled = 0
  const state = await statistics.reconciliationState()
  let launchState = state.launch
  const needsLaunchSnapshot = !launchState || launchState.isNextGenerationDue

  if (
    !state.legacyCohortExists ||
    (needsLaunchSnapshot && (await launchSourceMayHaveChanged(boards, launchState?.sourceGenerationId)))
  ) {
    const candidates = await Promise.all(
      launchCohortRegions.map((region) => loadLaunchCohortCandidates(boards, region)),
    )

    const euSnapshot = candidates.find((snapshot) => snapshot?.region === 'EU')

    if (!state.legacyCohortExists && euSnapshot) {
      await statistics.reconcileCohort(euSnapshot)
      reconciled++
    }

    const completeCandidates = candidates.every((snapshot) => snapshot !== null) ? candidates : null

    const isNewSource =
      completeCandidates !== null && launchSourceGenerationId(completeCandidates) !== launchState?.sourceGenerationId

    if (needsLaunchSnapshot && completeCandidates && isNewSource) {
      const launch = await statistics.reconcileLaunchCohort(completeCandidates)

      launchState = {
        generationId: launch.generationId,
        sourceGenerationId: launch.sourceGenerationId,
        decisionCount: launch.decisions.length,
        cohortIds: launch.cells.map(({ cohortId }) => cohortId),
        isNextGenerationDue: false,
      }

      reconciled++
    }
  }

  const awaitingCollections = await reservations.listAwaitingStatisticsCollections()
  const boundCollectionOperationIds = new Set(await statistics.boundCollectionOperationIds(awaitingCollections))

  for (const operationId of awaitingCollections) {
    if (boundCollectionOperationIds.has(operationId)) {
      await reservations.activateStatisticsCollection(operationId)
    }
  }

  const launchCohortIds = new Set(launchState?.cohortIds ?? [])

  const queuedCollections = await reservations.countQueuedStatisticsCollections()
  const collectionRoom = MAX_QUEUED_STATISTICS_COLLECTIONS - queuedCollections
  const collectionIntents = collectionRoom > 0 ? await statistics.collectionIntents(collectionRoom) : []

  for (const intent of collectionIntents) {
    const accepted = await reservations.reserveStatisticsCollection({
      kind: intent.kind,
      dedupeKey: intent.operationKey,
      operationKey: intent.operationKey,
      workClass: 'global-statistics',
      payload: { cohortId: intent.cohortId, brawlhallaId: intent.brawlhallaId },
      provenance: {
        source: 'statistics-cohort-reconciliation',
        requestedBy: launchCohortIds.has(intent.cohortId) ? 'issue-210' : 'issue-209',
      },
      maxAttempts: 3,
    })

    await statistics.recordCollectionOperation(intent, accepted.operationId)
    if ((await reservations.activateStatisticsCollection(accepted.operationId)) !== 'transitioned') {
      throw new Error('reserved Statistics collection could not be activated after owner binding')
    }

    if (accepted.outcome === 'accepted') {
      reconciled++
    }
  }

  const awaitingPublications = await reservations.listAwaitingStatisticsPublications()
  const boundPublicationOperationIds = new Set(await statistics.boundPublicationOperationIds(awaitingPublications))

  for (const operationId of awaitingPublications) {
    if (boundPublicationOperationIds.has(operationId)) {
      await reservations.activateStatisticsPublication(operationId)
    }
  }

  for (const intent of await statistics.publicationIntents()) {
    const accepted = await reservations.reserveStatisticsPublication({
      kind: intent.kind,
      dedupeKey: intent.operationKey,
      operationKey: intent.operationKey,
      workClass: 'global-statistics',
      payload: { generationId: intent.generationId, product: intent.product },
      provenance: { source: 'statistics-publication-validation', requestedBy: 'issue-210' },
      maxAttempts: 3,
    })

    if ((await statistics.recordPublicationOperation(intent, accepted.operationId)) === 'collection-active') {
      continue
    }

    if ((await reservations.activateStatisticsPublication(accepted.operationId)) !== 'transitioned') {
      throw new Error('reserved Statistics publication could not be activated after owner binding')
    }

    if (accepted.outcome === 'accepted') {
      reconciled++
    }
  }

  const awaitingLegendMeta = await reservations.listAwaitingStatisticsLegendMetaPublications()
  const boundLegendMeta = new Set(await statistics.boundLegendMetaPublicationOperationIds(awaitingLegendMeta))

  for (const operationId of awaitingLegendMeta) {
    if (boundLegendMeta.has(operationId)) {
      await reservations.activateStatisticsLegendMetaPublication(operationId)
    }
  }

  for (const intent of await statistics.legendMetaPublicationIntents()) {
    const accepted = await reservations.reserveStatisticsLegendMetaPublication({
      kind: intent.kind,
      dedupeKey: intent.operationKey,
      operationKey: intent.operationKey,
      workClass: 'global-statistics',
      payload: { generationId: intent.generationId },
      provenance: { source: 'statistics-legend-meta-publication', requestedBy: 'issue-211' },
      maxAttempts: 3,
    })

    await statistics.recordLegendMetaPublicationOperation(intent, accepted.operationId)
    if ((await reservations.activateStatisticsLegendMetaPublication(accepted.operationId)) !== 'transitioned') {
      throw new Error('reserved Legend Meta publication could not be activated after owner binding')
    }

    if (accepted.outcome === 'accepted') {
      reconciled++
    }
  }

  return reconciled
}

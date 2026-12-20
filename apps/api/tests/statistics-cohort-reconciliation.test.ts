import { describe, expect, test } from 'bun:test'
import type { RankingQueries } from '@brawltome/ranking'
import type { CohortCandidateSnapshot, StatisticsReservations, StatisticsTracer } from '@brawltome/statistics'
import { launchCohortRegions, selectFullLaunchCohort } from '@brawltome/statistics'
import {
  loadFullLaunchCohortCandidates,
  loadLaunchCohortCandidates,
  MAX_QUEUED_STATISTICS_COLLECTIONS,
  reconcileStatisticsCohort,
} from '../src/statistics-cohort-reconciliation'

type LeaderboardQueries = Pick<RankingQueries, 'getLeaderboard'>

const snapshotId = '00000000-0000-4000-8000-000000000001'
const generationId = '10000000-0000-4000-8000-000000000001'
const newerGenerationId = '10000000-0000-4000-8000-000000000002'

function view(page: number, ids: number[], hasMore: boolean) {
  return {
    status: 'fresh' as const,
    snapshotId,
    generationId,
    mode: '1v1' as const,
    region: 'EU' as const,
    observedAt: '2026-08-10T00:00:00.000Z',
    publishedAt: '2026-08-10T00:01:00.000Z',
    expectedNextPublicationAt: '2026-08-17T00:00:00.000Z',
    provenance: { source: 'brawlhalla-v1-ranked-leaderboard' as const, contractVersion: 1 as const, pageDepth: 2 },
    page,
    pageSize: 100,
    hasMore,
    totalRows: 3,
    entries: ids.map((id, index) => ({
      standing: (page - 1) * 100 + index + 1,
      sourceRank: (page - 1) * 100 + index + 1,
      identity: { type: 'one-vs-one-player' as const, player: { brawlhallaId: id, name: `Player ${id}` } },
      region: 'EU' as const,
      rating: 2000 + id,
      peakRating: 2100 + id,
      wins: 10,
      losses: 5,
      games: 15,
      tier: 'Diamond',
    })),
  }
}

describe('Statistics immutable Ranking adapter', () => {
  test('pins every page to the first snapshot and preserves generation lineage', async () => {
    const calls: Array<{ page: number; snapshotId?: string }> = []

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        calls.push({ page: input.page, snapshotId: input.snapshotId })

        return input.page === 1 ? view(1, [1, 2], true) : view(2, [3], false)
      },
    }

    expect(await loadLaunchCohortCandidates(ranking)).toEqual({
      snapshotId,
      generationId,
      observedAt: '2026-08-10T00:00:00.000Z',
      region: 'EU',
      mode: '1v1',
      candidates: [
        { brawlhallaId: 1, rating: 2001 },
        { brawlhallaId: 2, rating: 2002 },
        { brawlhallaId: 3, rating: 2003 },
      ],
    })

    expect(calls).toEqual([
      { page: 1, snapshotId: undefined },
      { page: 2, snapshotId },
    ])
  })

  test('loads exactly all nine pinned regional snapshots from one immutable generation', async () => {
    const calls: string[] = []

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        calls.push(`${input.region}:${input.page}`)
        const regionIndex = launchCohortRegions.indexOf(input.region as (typeof launchCohortRegions)[number])
        const regionalSnapshotId = `00000000-0000-4000-8000-${String(regionIndex + 1).padStart(12, '0')}`
        const regional = view(1, [regionIndex + 1], false)

        return {
          ...regional,
          snapshotId: regionalSnapshotId,
          region: input.region as (typeof launchCohortRegions)[number],
          entries: regional.entries.map((entry) => ({
            ...entry,
            region: input.region as (typeof launchCohortRegions)[number],
          })),
        }
      },
    }

    const snapshots = await loadFullLaunchCohortCandidates(ranking)

    expect(snapshots?.map(({ region }) => region)).toEqual([...launchCohortRegions])
    expect(new Set(snapshots?.map(({ generationId }) => generationId))).toEqual(new Set([generationId]))
    expect(calls).toEqual(launchCohortRegions.map((region) => `${region}:1`))
  })

  test('creates the full generation and initializes preserved #209 evidence on a fresh deployment', async () => {
    let reconciledSnapshots = 0
    const reconciledLegacyRegions: string[] = []

    const launchAudit = {
      generationId,
      methodologyVersion: 'full-launch-cohort-v1',
      sourceGenerationId: generationId,
      sourceObservedAt: '2026-08-10T00:00:00.000Z',
      observationWindow: { startsAt: '2026-08-10T00:00:00.000Z', endsAt: '2026-08-17T00:00:00.000Z' },
      capacityEnvelope: {},
      selectedPlayers: 0,
      state: 'insufficient-evidence',
      cells: [],
      decisions: [],
    } as never

    const statistics = {
      reconciliationState: async () => ({ legacyCohortExists: false, launch: null }),
      reconcileCohort: async (snapshot: { region: string }) => {
        reconciledLegacyRegions.push(snapshot.region)

        return { members: [] }
      },
      reconcileLaunchCohort: async (snapshots: unknown[]) => {
        reconciledSnapshots = snapshots.length

        return launchAudit
      },
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        const regionIndex = launchCohortRegions.indexOf(input.region as (typeof launchCohortRegions)[number])
        const regional = view(1, [regionIndex + 1], false)

        return {
          ...regional,
          snapshotId: `00000000-0000-4000-8000-${String(regionIndex + 1).padStart(12, '0')}`,
          region: input.region as (typeof launchCohortRegions)[number],
        }
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(2)
    expect(reconciledLegacyRegions).toEqual(['EU'])
    expect(reconciledSnapshots).toBe(9)
  })

  test('initializes #209 from EU when another launch region is unavailable', async () => {
    let legacyReconciliations = 0
    let launchReconciliations = 0

    const statistics = {
      reconciliationState: async () => ({ legacyCohortExists: false, launch: null }),
      reconcileCohort: async () => {
        legacyReconciliations++

        return { members: [] }
      },
      reconcileLaunchCohort: async () => {
        launchReconciliations++
        throw new Error('full launch cohort must wait for all regions')
      },
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        if (input.region !== 'EU') {
          return {
            status: 'unavailable',
            reason: 'not_yet_published',
            mode: input.mode,
            page: input.page,
            pageSize: input.pageSize ?? 50,
          }
        }

        return view(1, [1], false)
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(1)
    expect(legacyReconciliations).toBe(1)
    expect(launchReconciliations).toBe(0)
  })

  for (const scenario of [
    { name: 'probes one row per region while the launch generation is current', current: generationId },
    { name: 'reloads every region once a newer generation is published', current: newerGenerationId },
  ]) {
    test(scenario.name, async () => {
      const requests: Array<{ pageSize?: number }> = []
      let launchReconciliations = 0

      const statistics = {
        reconciliationState: async () => ({
          legacyCohortExists: true,
          launch: {
            generationId,
            sourceGenerationId: generationId,
            decisionCount: 2,
            cohortIds: [],
            isNextGenerationDue: true,
          },
        }),
        reconcileLaunchCohort: async () => {
          launchReconciliations++

          return { generationId, sourceGenerationId: scenario.current, decisions: [], cells: [] }
        },
        boundCollectionOperationIds: async () => [],
        collectionIntents: async () => [],
        boundPublicationOperationIds: async () => [],
        publicationIntents: async () => [],
        boundLegendMetaPublicationOperationIds: async () => [],
        legendMetaPublicationIntents: async () => [],
      } as unknown as StatisticsTracer

      const operations = {
        listAwaitingStatisticsCollections: async () => [],
        countQueuedStatisticsCollections: async () => 0,
        listAwaitingStatisticsPublications: async () => [],
        listAwaitingStatisticsLegendMetaPublications: async () => [],
      } as unknown as StatisticsReservations

      const ranking: LeaderboardQueries = {
        async getLeaderboard(input) {
          requests.push({ pageSize: input.pageSize })
          const regionIndex = launchCohortRegions.indexOf(input.region as (typeof launchCohortRegions)[number])

          return {
            ...view(1, [regionIndex + 1], false),
            generationId: scenario.current,
            snapshotId: `00000000-0000-4000-8000-${String(regionIndex + 1).padStart(12, '0')}`,
            region: input.region as (typeof launchCohortRegions)[number],
          }
        },
      }

      await reconcileStatisticsCohort(statistics, operations, ranking)

      const probes = requests.filter(({ pageSize }) => pageSize === 1)

      expect(probes).toHaveLength(launchCohortRegions.length)
      if (scenario.current === generationId) {
        expect(requests).toHaveLength(launchCohortRegions.length)
        expect(launchReconciliations).toBe(0)
      } else {
        expect(requests.length).toBeGreaterThan(launchCohortRegions.length)
        expect(launchReconciliations).toBe(1)
      }
    })
  }

  test('reconciles a launch source with one generation per region once, then only probes it', async () => {
    const requests: Array<{ pageSize?: number }> = []
    let launchReconciliations = 0
    let sourceGenerationId = generationId

    const statistics = {
      reconciliationState: async () => ({
        legacyCohortExists: true,
        launch: { generationId, sourceGenerationId, decisionCount: 2, cohortIds: [], isNextGenerationDue: true },
      }),
      reconcileLaunchCohort: async (snapshots: CohortCandidateSnapshot[]) => {
        launchReconciliations++
        // the real selection, so a source it cannot read fails here as it would in the worker
        sourceGenerationId = selectFullLaunchCohort(snapshots).sourceGenerationId

        return { generationId: newerGenerationId, sourceGenerationId, decisions: [], cells: [] }
      },
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    // each region's board is its own generation, observed a minute after the region before it
    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        requests.push({ pageSize: input.pageSize })
        const regionIndex = launchCohortRegions.indexOf(input.region as (typeof launchCohortRegions)[number])
        const position = String(regionIndex + 1).padStart(2, '0')

        return {
          ...view(1, [regionIndex + 1], false),
          generationId: `10000000-0000-4000-8000-0000000001${position}`,
          snapshotId: `00000000-0000-4000-8000-0000000001${position}`,
          observedAt: `2026-08-10T00:${position}:00.000Z`,
          region: input.region as (typeof launchCohortRegions)[number],
        }
      },
    }

    await reconcileStatisticsCohort(statistics, operations, ranking)

    expect(launchReconciliations).toBe(1)
    expect(sourceGenerationId).not.toBe(generationId)

    requests.length = 0
    await reconcileStatisticsCohort(statistics, operations, ranking)

    expect(launchReconciliations).toBe(1)
    expect(requests).toEqual(launchCohortRegions.map(() => ({ pageSize: 1 })))
  })

  test('skips the leaderboard entirely while the next generation is not due', async () => {
    let leaderboardRequests = 0

    const statistics = {
      reconciliationState: async () => ({
        legacyCohortExists: true,
        launch: {
          generationId,
          sourceGenerationId: generationId,
          decisionCount: 2,
          cohortIds: [],
          isNextGenerationDue: false,
        },
      }),
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard() {
        leaderboardRequests++

        return { status: 'unavailable' } as Awaited<ReturnType<LeaderboardQueries['getLeaderboard']>>
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(0)
    expect(leaderboardRequests).toBe(0)
  })

  test('bounds one saturated reconciliation pass without loading the full cohort audit', async () => {
    const awaitingCollections = Array.from({ length: 500 }, (_, index) => `awaiting-collection-${index}`)
    const awaitingPublications = Array.from({ length: 100 }, (_, index) => `awaiting-publication-${index}`)

    const intents = Array.from({ length: 500 }, (_, index) => ({
      cohortId: '20000000-0000-4000-8000-000000000001',
      brawlhallaId: index + 1,
      product: 'ranked' as const,
      kind: 'statistics-ranked-collection' as const,
      operationKey: `statistics:cohort:${index + 1}:ranked:v1`,
    }))

    let collectionBindingLookups = 0
    let publicationBindingLookups = 0
    let activatedCollections = 0
    let activatedPublications = 0

    const statistics = {
      reconciliationState: async () => ({
        legacyCohortExists: true,
        launch: {
          generationId,
          sourceGenerationId: generationId,
          decisionCount: 0,
          cohortIds: ['20000000-0000-4000-8000-000000000001'],
        },
      }),
      boundCollectionOperationIds: async (operationIds: readonly string[]) => {
        collectionBindingLookups = operationIds.length

        return [...operationIds]
      },
      collectionIntents: async (limit: number) => intents.slice(0, limit),
      recordCollectionOperation: async () => {},
      boundPublicationOperationIds: async (operationIds: readonly string[]) => {
        publicationBindingLookups = operationIds.length

        return [...operationIds]
      },
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => awaitingCollections,
      countQueuedStatisticsCollections: async () => 0,
      activateStatisticsCollection: async () => {
        activatedCollections++

        return 'transitioned' as const
      },
      reserveStatisticsCollection: async (_input: unknown) => ({
        outcome: 'accepted' as const,
        operationId: '30000000-0000-4000-8000-000000000001',
      }),
      listAwaitingStatisticsPublications: async () => awaitingPublications,
      activateStatisticsPublication: async () => {
        activatedPublications++

        return 'transitioned' as const
      },
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard() {
        throw new Error('settled generation must not reload Ranking snapshots')
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(MAX_QUEUED_STATISTICS_COLLECTIONS)
    expect(collectionBindingLookups).toBe(500)
    expect(publicationBindingLookups).toBe(100)
    expect(activatedCollections).toBe(500 + MAX_QUEUED_STATISTICS_COLLECTIONS)
    expect(activatedPublications).toBe(100)
  })

  test('reloads the leaderboards to replace a generation that stalled past its window', async () => {
    let launchReconciliations = 0

    const statistics = {
      reconciliationState: async () => ({
        legacyCohortExists: true,
        launch: {
          generationId,
          sourceGenerationId: generationId,
          decisionCount: 1,
          cohortIds: [],
          isNextGenerationDue: true,
        },
      }),
      reconcileLaunchCohort: async () => {
        launchReconciliations++

        return { generationId: newerGenerationId, sourceGenerationId: newerGenerationId, decisions: [], cells: [] }
      },
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        const regionIndex = launchCohortRegions.indexOf(input.region as (typeof launchCohortRegions)[number])
        const regional = view(1, [regionIndex + 1], false)

        return {
          ...regional,
          generationId: newerGenerationId,
          region: input.region as (typeof launchCohortRegions)[number],
          snapshotId: `00000000-0000-4000-8000-${String(regionIndex + 1).padStart(12, '0')}`,
        }
      },
    }

    await reconcileStatisticsCohort(statistics, operations, ranking)

    expect(launchReconciliations).toBe(1)
  })

  test('reserves no more collections while the queue is already full', async () => {
    let intentLookups = 0

    const statistics = {
      reconciliationState: async () => ({ legacyCohortExists: true, launch: null }),
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => {
        intentLookups++

        return []
      },
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [],
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => MAX_QUEUED_STATISTICS_COLLECTIONS,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        return {
          status: 'unavailable',
          reason: 'not_yet_published',
          mode: input.mode,
          page: input.page,
          pageSize: input.pageSize ?? 50,
        }
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(0)
    expect(intentLookups).toBe(0)
  })

  test('reserves and binds Legend Meta only after an immutable ranked decision exists', async () => {
    const calls: unknown[] = []

    const intent = {
      generationId,
      kind: 'statistics-legend-meta-publication' as const,
      operationKey: `statistics:${generationId}:legend-meta`,
    }

    const statistics = {
      reconciliationState: async () => ({
        legacyCohortExists: true,
        launch: { generationId, sourceGenerationId: generationId, decisionCount: 1, cohortIds: [] },
      }),
      boundCollectionOperationIds: async () => [],
      collectionIntents: async () => [],
      boundPublicationOperationIds: async () => [],
      publicationIntents: async () => [],
      boundLegendMetaPublicationOperationIds: async () => [],
      legendMetaPublicationIntents: async () => [intent],
      recordLegendMetaPublicationOperation: async (recordedIntent: unknown, operationId: string) => {
        calls.push({ recordedIntent, operationId })
      },
    } as unknown as StatisticsTracer

    const operations = {
      listAwaitingStatisticsCollections: async () => [],
      countQueuedStatisticsCollections: async () => 0,
      listAwaitingStatisticsPublications: async () => [],
      listAwaitingStatisticsLegendMetaPublications: async () => [],
      reserveStatisticsLegendMetaPublication: async (input: unknown) => {
        calls.push(input)

        return { outcome: 'accepted' as const, operationId: '30000000-0000-4000-8000-000000000001' }
      },
      activateStatisticsLegendMetaPublication: async (operationId: string) => {
        calls.push({ activated: operationId })

        return 'transitioned' as const
      },
    } as unknown as StatisticsReservations

    const ranking: LeaderboardQueries = {
      async getLeaderboard() {
        throw new Error('an active generation must not reload Ranking snapshots')
      },
    }

    expect(await reconcileStatisticsCohort(statistics, operations, ranking)).toBe(1)

    expect(calls).toContainEqual({
      kind: 'statistics-legend-meta-publication',
      dedupeKey: intent.operationKey,
      operationKey: intent.operationKey,
      workClass: 'global-statistics',
      payload: { generationId },
      provenance: { source: 'statistics-legend-meta-publication', requestedBy: 'issue-211' },
      maxAttempts: 3,
    })

    expect(calls).toContainEqual({ activated: '30000000-0000-4000-8000-000000000001' })
  })

  test('returns no cohort before Rankings publishes the EU snapshot', async () => {
    const ranking: LeaderboardQueries = {
      async getLeaderboard(input) {
        return {
          status: 'unavailable',
          reason: 'not_yet_published',
          mode: input.mode,
          page: input.page,
          pageSize: input.pageSize ?? 50,
        }
      },
    }

    expect(await loadLaunchCohortCandidates(ranking)).toBeNull()
  })
})

import { buildGlobal, collectionCanPublish, validateRegionRows } from '../domain/board-rules'
import {
  defaultLeaderboardIntervalMs,
  defaultLeaderboardPageDepth,
  leaderboardModeFromOperationKind,
  maxLeaderboardPageDepth,
} from '../domain/leaderboard-operation'
import type {
  LeaderboardScope,
  PublicationResult,
  PublishedLeaderboardRow,
  RankingPublicationAuthorization,
  RankingPublicationStore,
} from '../domain/leaderboard-publication'
import {
  LeaderboardCandidateError,
  LeaderboardEffectConflictError,
  LeaderboardLeaseLostError,
  regionPublicationKey,
} from '../domain/leaderboard-publication'
import type {
  LeaderboardMode,
  LeaderboardPageSource,
  RegionalLeaderboardScope,
  SourceLeaderboardPage,
} from '../domain/leaderboard-source'
import { LeaderboardSourceError, regionalLeaderboardScopes } from '../domain/leaderboard-source'

function validateDepth(depth: number): void {
  if (!Number.isSafeInteger(depth) || depth < 1 || depth > maxLeaderboardPageDepth) {
    throw new LeaderboardCandidateError(`page depth must be between 1 and ${maxLeaderboardPageDepth}`)
  }
}

function errorDetails(error: unknown): { code: string; message: string } {
  if (error && typeof error === 'object') {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : 'leaderboard_collection_failed'

    const message =
      'message' in error && typeof error.message === 'string' ? error.message : 'Unknown collection failure'

    return { code, message }
  }

  return { code: 'leaderboard_collection_failed', message: 'Unknown collection failure' }
}

type CollectionInput = {
  mode: LeaderboardMode
  authorization: RankingPublicationAuthorization
  source: LeaderboardPageSource
  publication: RankingPublicationStore
  pageDepth?: number
  intervalMs?: number
  clock?: () => Date
}

type CollectionRun = Pick<CollectionInput, 'mode' | 'authorization' | 'source' | 'publication'> & {
  depth: number
  clock: () => Date
  startedAt: Date
  scheduleWindowAt: Date
  expectedNextPublicationAt: Date
}

type CollectedRegion = {
  status: 'collected'
  observedAt: Date
  pageCount: number
  rows: readonly PublishedLeaderboardRow[]
}

type RegionCollection = CollectedRegion | { status: 'failed'; error: unknown }

function startCollectionRun(input: CollectionInput): CollectionRun {
  if (leaderboardModeFromOperationKind(input.authorization.operationKind) !== input.mode) {
    throw new LeaderboardCandidateError('leaderboard operation kind does not match collection mode')
  }

  const depth = input.pageDepth ?? defaultLeaderboardPageDepth

  validateDepth(depth)

  const intervalMs = input.intervalMs ?? defaultLeaderboardIntervalMs

  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0) {
    throw new LeaderboardCandidateError('publication interval must be a positive safe integer')
  }

  const clock = input.clock ?? (() => new Date())
  const startedAt = clock()
  const windowAt = input.authorization.scheduleWindowAt
  const scheduleWindowAt = windowAt ? new Date(windowAt) : startedAt

  return {
    mode: input.mode,
    authorization: input.authorization,
    source: input.source,
    publication: input.publication,
    depth,
    clock,
    startedAt,
    scheduleWindowAt,
    expectedNextPublicationAt: new Date(scheduleWindowAt.getTime() + intervalMs),
  }
}

async function recordFailure(run: CollectionRun, scope: LeaderboardScope, error: unknown): Promise<void> {
  const recorded = await run.publication.recordCollectionFailure(run.authorization, {
    mode: run.mode,
    scope,
    checkedAt: run.clock(),
    ...errorDetails(error),
  })

  if (recorded === 'lease-lost') {
    throw new LeaderboardLeaseLostError()
  }
}

async function fetchRegionPages(run: CollectionRun, region: RegionalLeaderboardScope) {
  const pages: SourceLeaderboardPage[] = []

  for (let page = 1; page <= run.depth; page += 1) {
    pages.push(await run.source.fetchPage({ mode: run.mode, region, page }))

    if (collectionCanPublish(run.mode, pages, run.depth)) {
      break
    }
  }

  return pages
}

function isRateLimited(error: unknown): boolean {
  return error instanceof LeaderboardSourceError && error.code === 'source_rate_limited'
}

// a rate limit holds every region, so it stops the scan and leaves the wait to durable backoff. any other failure
// belongs to this region alone
async function collectRegion(run: CollectionRun, region: RegionalLeaderboardScope): Promise<RegionCollection> {
  const observedAt = run.clock()

  try {
    const pages = await fetchRegionPages(run, region)
    const rows = validateRegionRows(run.mode, region, pages, run.depth)

    return { status: 'collected', observedAt, pageCount: pages.length, rows }
  } catch (error) {
    if (error instanceof LeaderboardLeaseLostError) {
      throw error
    }

    await recordFailure(run, region, error)

    if (isRateLimited(error)) {
      throw error
    }

    return { status: 'failed', error }
  }
}

function throwUnlessPublished(result: PublicationResult): void {
  if (result === 'lease-lost') {
    throw new LeaderboardLeaseLostError()
  }

  if (result === 'effect-conflict') {
    throw new LeaderboardEffectConflictError()
  }
}

async function publishRegion(run: CollectionRun, region: RegionalLeaderboardScope, collected: CollectedRegion) {
  const result = await run.publication.publishRegion(run.authorization, {
    mode: run.mode,
    operationKey: regionPublicationKey(run.authorization.operationKey, region),
    observedAt: collected.observedAt,
    scheduleWindowAt: run.scheduleWindowAt,
    expectedNextPublicationAt: run.expectedNextPublicationAt,
    pageDepth: run.depth,
    scopePageDepths: { [region]: collected.pageCount },
    snapshots: new Map([[region, collected.rows]]),
  })

  throwUnlessPublished(result)
}

async function buildGlobalOrRecordFailure(
  run: CollectionRun,
  boards: ReadonlyMap<RegionalLeaderboardScope, readonly PublishedLeaderboardRow[]>,
  staleRegions: readonly RegionalLeaderboardScope[],
) {
  try {
    return buildGlobal(run.mode, boards, staleRegions)
  } catch (error) {
    await recordFailure(run, 'all', error)

    throw error
  }
}

async function publishGlobalBoard(
  run: CollectionRun,
  boards: ReadonlyMap<RegionalLeaderboardScope, readonly PublishedLeaderboardRow[]>,
  staleRegions: readonly RegionalLeaderboardScope[],
): Promise<PublicationResult> {
  const rows = await buildGlobalOrRecordFailure(run, boards, staleRegions)

  const result = await run.publication.publishGeneration(run.authorization, {
    mode: run.mode,
    operationKey: run.authorization.operationKey,
    observedAt: run.startedAt,
    scheduleWindowAt: run.scheduleWindowAt,
    expectedNextPublicationAt: run.expectedNextPublicationAt,
    pageDepth: run.depth,
    staleRegions,
    snapshots: new Map([['all', rows]]),
  })

  throwUnlessPublished(result)

  return result
}

// each region publishes as soon as it is collected, so a region the source keeps failing holds back no other. a
// failed region keeps its last board, which the global board carries and names stale. publishing the global board
// closes the window. only a lost lease, a rate limit or a window with no region collected fails the scan, and its
// retry skips the regions this window already published
export async function collectAndPublishLeaderboardGeneration(input: CollectionInput): Promise<PublicationResult> {
  const run = startCollectionRun(input)
  const earlierBoards = await run.publication.readLatestRegionalBoards(run.mode)
  const boards = new Map<RegionalLeaderboardScope, readonly PublishedLeaderboardRow[]>()
  const staleRegions: RegionalLeaderboardScope[] = []
  const failures: unknown[] = []

  for (const region of regionalLeaderboardScopes) {
    const earlier = earlierBoards.get(region)

    // a retry keeps what an earlier attempt of this window published
    if (earlier?.operationKey === regionPublicationKey(run.authorization.operationKey, region)) {
      boards.set(region, earlier.rows)
      continue
    }

    const collection = await collectRegion(run, region)

    if (collection.status === 'collected') {
      await publishRegion(run, region, collection)
      boards.set(region, collection.rows)
      continue
    }

    staleRegions.push(region)
    failures.push(collection.error)

    if (earlier) {
      boards.set(region, earlier.rows)
    }
  }

  if (staleRegions.length === regionalLeaderboardScopes.length) {
    throw failures[0]
  }

  return publishGlobalBoard(run, boards, staleRegions)
}

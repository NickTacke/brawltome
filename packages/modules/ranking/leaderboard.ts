import { resolveTier } from './commands/sweep-helpers'
import type {
  LeaderboardMode,
  RegionalLeaderboardScope,
  SourceLeaderboardIdentity,
  SourceLeaderboardPage,
  SourcePlayer,
} from './v1-leaderboard-source'
import { LeaderboardSourceError, leaderboardSourcePageSize, regionalLeaderboardScopes } from './v1-leaderboard-source'

export const defaultLeaderboardPageDepth = 20
export const maxLeaderboardPageDepth = 20
export const defaultLeaderboardIntervalMs = 15 * 60 * 1000

export type LeaderboardScope = 'all' | RegionalLeaderboardScope
export type LeaderboardOperationKind =
  | 'leaderboard-1v1'
  | 'leaderboard-2v2'
  | 'leaderboard-solo-2v2'
  | 'leaderboard-3v3'

export type PublishedLeaderboardContestant = { brawlhallaId: number; name: string }
export type PublishedLeaderboardIdentity =
  | { type: 'one-vs-one-player'; player: PublishedLeaderboardContestant }
  | {
      type: 'fixed-two-vs-two-team'
      players: readonly [PublishedLeaderboardContestant, PublishedLeaderboardContestant]
    }
  | { type: 'solo-two-vs-two-player'; player: PublishedLeaderboardContestant }
  | { type: 'three-vs-three-player'; player: PublishedLeaderboardContestant }

export type PublishedLeaderboardRow = {
  standing: number
  sourceRank: number
  identity: PublishedLeaderboardIdentity
  region: RegionalLeaderboardScope
  rating: number
  peakRating: number
  wins: number
  losses: number
  tier: string | null
}

export type LeaderboardGenerationCandidate = {
  mode: LeaderboardMode
  operationKey: string
  observedAt: Date
  scheduleWindowAt: Date
  expectedNextPublicationAt: Date
  pageDepth: number
  scopePageDepths?: Partial<Record<LeaderboardScope, number>>
  /** Regions whose rows on the global board come from an earlier scan, because this one could not collect them. */
  staleRegions?: readonly RegionalLeaderboardScope[]
  snapshots: ReadonlyMap<LeaderboardScope, readonly PublishedLeaderboardRow[]>
}

/** The newest board a region has published, and the publication that holds it. */
export type PublishedRegionalBoard = {
  operationKey: string
  rows: readonly PublishedLeaderboardRow[]
}

export type RankingPublicationAuthorization = {
  operationId: string
  effectOperationId?: string
  operationKey: string
  operationKind: LeaderboardOperationKind
  leaseOwner: string
  leaseToken: number
  scheduleWindowAt: string | null
}

export type PublicationResult = 'published' | 'already-published' | 'effect-conflict' | 'lease-lost'

export type LeaderboardView =
  | {
      status: 'fresh' | 'stale'
      snapshotId: string
      generationId: string
      mode: LeaderboardMode
      region: LeaderboardScope
      observedAt: string
      publishedAt: string
      expectedNextPublicationAt: string
      provenance:
        | {
            source: 'brawlhalla-v1-ranked-leaderboard'
            contractVersion: 1 | 2
            pageDepth: number
          }
        | {
            source: 'v2-legacy'
            contractVersion: 1
            sourceChecksum: string
            importedAt: string
            completeness: 'frozen-repository-rows'
          }
      page: number
      pageSize: number
      hasMore: boolean
      totalRows: number
      /** Ordered by rating, with `standing` as the place by rating rather than the stored one. */
      entries: Array<Omit<PublishedLeaderboardRow, 'peakRating'> & { peakRating: number | null; games: number }>
    }
  | {
      status: 'unavailable'
      reason: 'not_yet_published' | 'snapshot_not_found'
      mode: LeaderboardMode
      page: number
      pageSize: number
    }

export type RecentActivityEntry = {
  /** Place on the whole board by rating, not the stored standing. */
  standing: number
  identity: PublishedLeaderboardIdentity
  region: RegionalLeaderboardScope
  rating: number
  ratingDelta: number
  winsDelta: number
  lossesDelta: number
  gamesDelta: number
}

export type RecentActivityView =
  | {
      status: 'fresh' | 'stale'
      mode: LeaderboardMode
      region: LeaderboardScope
      currentSnapshotId: string
      previousObservedAt: string
      currentObservedAt: string
      publishedAt: string
      expectedNextPublicationAt: string
      provenance: {
        source: 'brawlhalla-v1-ranked-leaderboard'
        contractVersion: 1 | 2
        pageDepth: number
      }
      page: number
      pageSize: number
      hasMore: boolean
      totalRows: number
      entries: RecentActivityEntry[]
    }
  | {
      status: 'unavailable'
      reason: 'not_enough_history' | 'scan_gap'
      mode: LeaderboardMode
      region: LeaderboardScope
      page: number
      pageSize: number
    }

type RecentActivityUnavailableReason = Extract<RecentActivityView, { status: 'unavailable' }>['reason']

export type RecentMoversView =
  | {
      status: 'available'
      mode: LeaderboardMode
      region: LeaderboardScope
      currentSnapshotId: string
      climbers: RecentActivityEntry[]
      drops: RecentActivityEntry[]
      mostGames: RecentActivityEntry[]
    }
  | {
      status: 'unavailable'
      reason: RecentActivityUnavailableReason
      mode: LeaderboardMode
      region: LeaderboardScope
    }

export type RecentMoversQueries = {
  /** The hour's biggest climbers, drops and most games, each ranked across everyone who played in it. */
  getRecentMovers(input: { mode: LeaderboardMode; region: LeaderboardScope }): Promise<RecentMoversView>
}

export type PlayerValhallanEvidence = {
  oneVsOne: boolean
  fixedTwoVsTwoTeams: Array<{ brawlhallaIdOne: number; brawlhallaIdTwo: number }>
  soloTwoVsTwo: boolean
}

export type PlayerValhallanQueries = {
  playerValhallanEvidenceById(brawlhallaId: number): Promise<PlayerValhallanEvidence | null>
}

export type RankingQueries = {
  getLeaderboard(input: {
    mode: LeaderboardMode
    region: LeaderboardScope
    page: number
    pageSize?: number
    snapshotId?: string
    now?: Date
  }): Promise<LeaderboardView>
  getRecentActivity(input: {
    mode: LeaderboardMode
    region: LeaderboardScope
    page: number
    pageSize?: number
    snapshotId?: string
    now?: Date
  }): Promise<RecentActivityView>
}

export type RankingPublicationStore = {
  readLatestRegionalBoards(
    mode: LeaderboardMode,
  ): Promise<ReadonlyMap<RegionalLeaderboardScope, PublishedRegionalBoard>>
  /** Publishes one region's board as soon as it is collected, without closing the window. */
  publishRegion(
    authorization: RankingPublicationAuthorization,
    candidate: LeaderboardGenerationCandidate,
  ): Promise<PublicationResult>
  /** Publishes the global board and records the window's effect, which closes the window. */
  publishGeneration(
    authorization: RankingPublicationAuthorization,
    candidate: LeaderboardGenerationCandidate,
  ): Promise<PublicationResult>
  recordCollectionFailure(
    authorization: RankingPublicationAuthorization,
    failure: { mode: LeaderboardMode; scope: LeaderboardScope; checkedAt: Date; code: string; message: string },
  ): Promise<'recorded' | 'lease-lost'>
}

export type LeaderboardPageSource = {
  fetchPage(input: {
    mode: LeaderboardMode
    region: RegionalLeaderboardScope
    page: number
  }): Promise<SourceLeaderboardPage>
}

export class LeaderboardCandidateError extends Error {
  readonly code = 'leaderboard_candidate_invalid'

  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message)
    this.name = 'LeaderboardCandidateError'
  }
}

export class LeaderboardLeaseLostError extends Error {
  readonly code = 'leaderboard_lease_lost'
  readonly retryable = true

  constructor() {
    super('Leaderboard publication lease was lost')
    this.name = 'LeaderboardLeaseLostError'
  }
}

export class LeaderboardEffectConflictError extends Error {
  readonly code = 'leaderboard_effect_conflict'
  readonly retryable = false

  constructor() {
    super('Leaderboard operation key belongs to a different durable effect')
    this.name = 'LeaderboardEffectConflictError'
  }
}

const leaderboardModeByOperationKind: Record<LeaderboardOperationKind, LeaderboardMode> = {
  'leaderboard-1v1': '1v1',
  'leaderboard-2v2': '2v2',
  'leaderboard-solo-2v2': 'solo2v2',
  'leaderboard-3v3': '3v3',
}

export function leaderboardModeFromOperationKind(kind: LeaderboardOperationKind): LeaderboardMode {
  return leaderboardModeByOperationKind[kind]
}

/** The key of one region's publication within a scan, next to the scan's own key on the global board. */
export function regionPublicationKey(operationKey: string, region: RegionalLeaderboardScope): string {
  return `${operationKey}:${region}`
}

function validateDepth(depth: number): void {
  if (!Number.isSafeInteger(depth) || depth < 1 || depth > maxLeaderboardPageDepth) {
    throw new LeaderboardCandidateError(`page depth must be between 1 and ${maxLeaderboardPageDepth}`)
  }
}

function collectionCanPublish(mode: LeaderboardMode, pages: readonly SourceLeaderboardPage[], depth: number): boolean {
  const lastPage = pages.at(-1)

  if (!lastPage) {
    return false
  }

  if (pages.length >= Math.min(lastPage.totalPages, depth)) {
    return true
  }

  return mode === '3v3' && lastPage.rankings.every(({ tier }) => tier !== null && !tier.startsWith('Valhallan'))
}

export type LeaderboardDeepCrawlStanding = {
  brawlhallaId: number
  name: string
  region: string
  rating: number
  peakRating: number
  tier: string
  wins: number
  games: number
}

// The deep crawl feeds Players directly rather than publishing a generation: one standing per 1v1 or solo 2v2 player
// row, with the
// tier resolved the same way publication does.
export function leaderboardDeepCrawlStandings(page: SourceLeaderboardPage): LeaderboardDeepCrawlStanding[] {
  return page.rankings.flatMap((row) => {
    if (row.identity.type !== 'one-vs-one-player' && row.identity.type !== 'solo-two-vs-two-player') {
      return []
    }

    return [
      {
        brawlhallaId: row.identity.player.id,
        name: row.identity.player.username,
        region: row.region,
        rating: row.rating,
        peakRating: row.best_rating,
        tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
        wins: row.wins,
        games: row.wins + row.losses,
      },
    ]
  })
}

export type LeaderboardDeepCrawlTeam = Omit<LeaderboardDeepCrawlStanding, 'brawlhallaId' | 'name'> & {
  brawlhallaIdOne: number
  brawlhallaIdTwo: number
}

// Fixed 2v2 rows carry the usernames from when the team formed, so only the team's numbers are kept.
export function leaderboardDeepCrawlTeams(page: SourceLeaderboardPage): LeaderboardDeepCrawlTeam[] {
  return page.rankings.flatMap((row) => {
    if (row.identity.type !== 'fixed-two-vs-two-team') {
      return []
    }

    const [one, two] = row.identity.players

    return [
      {
        brawlhallaIdOne: one.id,
        brawlhallaIdTwo: two.id,
        region: row.region,
        rating: row.rating,
        peakRating: row.best_rating,
        tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
        wins: row.wins,
        games: row.wins + row.losses,
      },
    ]
  })
}

function publishedIdentity(identity: SourceLeaderboardIdentity): PublishedLeaderboardIdentity {
  if (identity.type === 'fixed-two-vs-two-team') {
    const [first, second] = identity.players

    return { type: identity.type, players: [publishedContestant(first), publishedContestant(second)] }
  }

  return {
    type: identity.type,
    player: { brawlhallaId: identity.player.id, name: identity.player.username },
  }
}

function publishedContestant({ id, username }: SourcePlayer): PublishedLeaderboardContestant {
  return { brawlhallaId: id, name: username }
}

function identityKey(mode: LeaderboardMode, identity: PublishedLeaderboardIdentity): string {
  if (mode === '1v1' && identity.type === 'one-vs-one-player') {
    return String(identity.player.brawlhallaId)
  }

  if (mode === 'solo2v2' && identity.type === 'solo-two-vs-two-player') {
    return String(identity.player.brawlhallaId)
  }

  if (mode === '3v3' && identity.type === 'three-vs-three-player') {
    return String(identity.player.brawlhallaId)
  }

  if (mode === '2v2' && identity.type === 'fixed-two-vs-two-team') {
    const [first, second] = identity.players

    if (
      first.brawlhallaId > second.brawlhallaId ||
      (first.brawlhallaId === second.brawlhallaId && first.name === second.name)
    ) {
      throw new LeaderboardCandidateError('fixed 2v2 identity must use canonical distinct participant slots')
    }

    return `${first.brawlhallaId}:${second.brawlhallaId}`
  }

  throw new LeaderboardCandidateError(`${mode} candidate contains a mismatched identity discriminator`)
}

function validateRegionRows(
  mode: LeaderboardMode,
  region: RegionalLeaderboardScope,
  pages: readonly SourceLeaderboardPage[],
  depth: number,
) {
  if (pages.length === 0 || pages.length > depth || !collectionCanPublish(mode, pages, depth)) {
    throw new LeaderboardCandidateError(`${mode}/${region} candidate is incomplete`)
  }

  const totalPages = pages[0]?.totalPages

  // Zero source pages is an empty region; it publishes an empty regional snapshot.
  if (totalPages === 0 && pages.length === 1 && pages[0]?.rankings.length === 0) {
    return []
  }

  if (!totalPages) {
    throw new LeaderboardCandidateError(`${mode}/${region} does not contain source pages`)
  }

  const rowsByIdentity = new Map<string, PublishedLeaderboardRow>()
  const ranks = new Set<number>()
  let priorRank = 0

  for (const [pageIndex, page] of pages.entries()) {
    if (page.totalPages !== totalPages) {
      // The live leaderboard grew or shrank between page reads; a fresh collection will see one consistent size.
      throw new LeaderboardCandidateError(`${mode}/${region} total_pages changed during collection`, true)
    }

    const isSourceTerminal = pageIndex + 1 === totalPages

    if (!isSourceTerminal && page.rankings.length !== leaderboardSourcePageSize) {
      throw new LeaderboardCandidateError(`${mode}/${region} page ${pageIndex + 1} is incomplete`)
    }

    if (page.rankings.length === 0) {
      throw new LeaderboardCandidateError(`${mode}/${region} page ${pageIndex + 1} is empty`)
    }

    for (const row of page.rankings) {
      const identity = publishedIdentity(row.identity)
      const key = identityKey(mode, identity)

      if (ranks.has(row.rank)) {
        throw new LeaderboardCandidateError(`${mode}/${region} contains duplicate source rank ${row.rank}`)
      }

      if (row.rank <= priorRank) {
        throw new LeaderboardCandidateError(`${mode}/${region} source ranks are not strictly increasing`)
      }

      ranks.add(row.rank)
      priorRank = row.rank

      const candidate = {
        standing: row.rank,
        sourceRank: row.rank,
        identity,
        // Requested scope controls roster membership; row region is current-player metadata.
        region: row.region,
        rating: row.rating,
        peakRating: row.best_rating,
        wins: row.wins,
        losses: row.losses,
        tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
      }

      const existing = rowsByIdentity.get(key)

      if (!existing || compareDuplicateRows(candidate, existing) < 0) {
        rowsByIdentity.set(key, candidate)
      }
    }
  }

  // brawlhalla lists visiting players by more than rating, so its order and rank are the regional board
  return [...rowsByIdentity.values()].sort((left, right) => left.sourceRank - right.sourceRank)
}

const regionOrder = new Map(regionalLeaderboardScopes.map((region, index) => [region, index]))

function firstIdentityId(identity: PublishedLeaderboardIdentity): number {
  return identity.type === 'fixed-two-vs-two-team' ? identity.players[0].brawlhallaId : identity.player.brawlhallaId
}

function comparePublishedRows(left: PublishedLeaderboardRow, right: PublishedLeaderboardRow): number {
  return (
    right.rating - left.rating ||
    right.wins - left.wins ||
    identityKeyForSort(left.identity).localeCompare(identityKeyForSort(right.identity), 'en', { numeric: true })
  )
}

function compareDuplicateRows(left: PublishedLeaderboardRow, right: PublishedLeaderboardRow): number {
  return (
    right.rating - left.rating ||
    right.wins - left.wins ||
    right.peakRating - left.peakRating ||
    left.losses - right.losses ||
    left.sourceRank - right.sourceRank ||
    (regionOrder.get(left.region) ?? 0) - (regionOrder.get(right.region) ?? 0) ||
    firstIdentityId(left.identity) - firstIdentityId(right.identity) ||
    identityKeyForSort(left.identity).localeCompare(identityKeyForSort(right.identity))
  )
}

function identityKeyForSort(identity: PublishedLeaderboardIdentity): string {
  return identity.type === 'fixed-two-vs-two-team'
    ? `${identity.players[0].brawlhallaId}:${identity.players[1].brawlhallaId}`
    : String(identity.player.brawlhallaId)
}

type GlobalCandidate = { row: PublishedLeaderboardRow; isCarried: boolean }

// a carried row can be hours old, so any fresh row of the same player wins; between two alike, the stronger one does
function isBetterGlobalRow(candidate: GlobalCandidate, existing: GlobalCandidate | undefined): boolean {
  if (!existing) {
    return true
  }

  if (candidate.isCarried !== existing.isCarried) {
    return existing.isCarried
  }

  return compareDuplicateRows(candidate.row, existing.row) < 0
}

// a region missing here has never published a board, so the global board goes without it until it does
function buildGlobal(
  mode: LeaderboardMode,
  regional: ReadonlyMap<RegionalLeaderboardScope, readonly PublishedLeaderboardRow[]>,
  staleRegions: readonly RegionalLeaderboardScope[],
) {
  const strongest = new Map<string, GlobalCandidate>()

  for (const region of regionalLeaderboardScopes) {
    const isCarried = staleRegions.includes(region)

    for (const row of regional.get(region) ?? []) {
      const key = identityKey(mode, row.identity)
      const candidate = { row, isCarried }

      if (isBetterGlobalRow(candidate, strongest.get(key))) {
        strongest.set(key, candidate)
      }
    }
  }

  if (strongest.size === 0) {
    throw new LeaderboardCandidateError(`${mode} candidate has no ranked rows in any region`)
  }

  const rows = [...strongest.values()].map(({ row }) => row)

  return rows.sort(comparePublishedRows).map((row, index) => ({ ...row, standing: index + 1 }))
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
  // ponytail: partial pages stay in memory; persist staging only if restart waste prevents hourly publication.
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

/**
 * Scans every region of one mode. Each region's board publishes as soon as it is collected, so a region the source
 * keeps failing holds back no other region. A failed region keeps its last published board, and the global board
 * carries those rows and names the region stale. Publishing the global board closes the window.
 *
 * Only a lost lease, a rate limit or a window where no region could be collected fails the scan. Its retry skips the
 * regions this window already published.
 */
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

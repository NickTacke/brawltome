import type {
  PublishedLeaderboardContestant,
  PublishedLeaderboardIdentity,
  PublishedLeaderboardRow,
} from './leaderboard-publication'
import { LeaderboardCandidateError } from './leaderboard-publication'
import type {
  LeaderboardMode,
  RegionalLeaderboardScope,
  SourceLeaderboardIdentity,
  SourceLeaderboardPage,
  SourceLeaderboardRow,
  SourcePlayer,
} from './leaderboard-source'
import { leaderboardSourcePageSize, regionalLeaderboardScopes } from './leaderboard-source'
import { resolveTier } from './resolve-tier'

export function collectionCanPublish(
  mode: LeaderboardMode,
  pages: readonly SourceLeaderboardPage[],
  depth: number,
): boolean {
  const lastPage = pages.at(-1)

  if (!lastPage) {
    return false
  }

  if (pages.length >= Math.min(lastPage.totalPages, depth)) {
    return true
  }

  return mode === '3v3' && lastPage.rankings.every(({ tier }) => tier !== null && !tier.startsWith('Valhallan'))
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

function requireWholePage(board: string, page: SourceLeaderboardPage, pageNumber: number, totalPages: number): void {
  if (page.totalPages !== totalPages) {
    // the live leaderboard grew or shrank between page reads; a fresh collection sees one consistent size
    throw new LeaderboardCandidateError(`${board} total_pages changed during collection`, true)
  }

  const isSourceTerminal = pageNumber === totalPages

  if (!isSourceTerminal && page.rankings.length !== leaderboardSourcePageSize) {
    throw new LeaderboardCandidateError(`${board} page ${pageNumber} is incomplete`)
  }

  if (page.rankings.length === 0) {
    throw new LeaderboardCandidateError(`${board} page ${pageNumber} is empty`)
  }
}

function requireNextRank(board: string, rank: number, earlierRanks: ReadonlySet<number>, priorRank: number): void {
  if (earlierRanks.has(rank)) {
    throw new LeaderboardCandidateError(`${board} contains duplicate source rank ${rank}`)
  }

  if (rank <= priorRank) {
    throw new LeaderboardCandidateError(`${board} source ranks are not strictly increasing`)
  }
}

function publishedRow(row: SourceLeaderboardRow, identity: PublishedLeaderboardIdentity): PublishedLeaderboardRow {
  return {
    standing: row.rank,
    sourceRank: row.rank,
    identity,
    // the requested scope decides roster membership; the row's region is current-player metadata
    region: row.region,
    rating: row.rating,
    peakRating: row.best_rating,
    wins: row.wins,
    losses: row.losses,
    tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
  }
}

export function validateRegionRows(
  mode: LeaderboardMode,
  region: RegionalLeaderboardScope,
  pages: readonly SourceLeaderboardPage[],
  depth: number,
) {
  const board = `${mode}/${region}`

  if (pages.length === 0 || pages.length > depth || !collectionCanPublish(mode, pages, depth)) {
    throw new LeaderboardCandidateError(`${board} candidate is incomplete`)
  }

  const totalPages = pages[0]?.totalPages

  // zero source pages is an empty region, which publishes an empty snapshot
  if (totalPages === 0 && pages.length === 1 && pages[0]?.rankings.length === 0) {
    return []
  }

  if (!totalPages) {
    throw new LeaderboardCandidateError(`${board} does not contain source pages`)
  }

  const rowsByIdentity = new Map<string, PublishedLeaderboardRow>()
  const ranks = new Set<number>()
  let priorRank = 0

  for (const [pageIndex, page] of pages.entries()) {
    requireWholePage(board, page, pageIndex + 1, totalPages)

    for (const row of page.rankings) {
      const identity = publishedIdentity(row.identity)
      const key = identityKey(mode, identity)

      requireNextRank(board, row.rank, ranks, priorRank)
      ranks.add(row.rank)
      priorRank = row.rank

      const candidate = publishedRow(row, identity)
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
export function buildGlobal(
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

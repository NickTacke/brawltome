import type {
  LeaderboardMode,
  RegionalLeaderboardScope,
  SourceErrorReason,
  SourceLeaderboardIdentity,
  SourceLeaderboardPage,
  SourceLeaderboardRow,
  SourcePlayer,
} from './leaderboard-source'
import {
  LeaderboardSourceError,
  leaderboardModes,
  leaderboardSourcePageSize,
  regionalLeaderboardScopes,
} from './leaderboard-source'

// the V1 endpoint returns 'JPS' for Japan, the rest of the codebase uses 'JPN'
export function normalizeRegion(region: string): string {
  return region === 'JPS' ? 'JPN' : region
}

function invalid(message: string, reason?: SourceErrorReason): never {
  throw new LeaderboardSourceError('source_contract_invalid', message, false, { reason })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requiredInteger(value: unknown, field: string, minimum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > 2_147_483_647) {
    invalid(`${field} must be an integer between ${minimum} and 2147483647`)
  }

  return value
}

function isRegionalScope(value: unknown): value is RegionalLeaderboardScope {
  return regionalLeaderboardScopes.some((scope) => scope === value)
}

function requiredName(value: unknown, field: string, playerId: number): string {
  if (typeof value !== 'string' || [...value].length > 256) {
    invalid(`${field} must be a string containing at most 256 Unicode characters`)
  }

  return /[^\p{Separator}\p{Format}]/u.test(value) ? value : `Name unavailable #${playerId}`
}

function decodePlayer(value: unknown, field: string): SourcePlayer {
  if (!isObject(value)) {
    invalid(`${field} must be an object`)
  }

  const id = requiredInteger(value.id, `${field}.id`, 1)

  return {
    id,
    username: requiredName(value.username, `${field}.username`, id),
  }
}

function canonicalTeam(players: readonly SourcePlayer[], index: number): readonly [SourcePlayer, SourcePlayer] {
  const [first, second] = players

  if (!first || !second) {
    invalid(`rankings[${index}].players must contain two players`)
  }

  if (first.id === second.id && first.username === second.username) {
    throw new LeaderboardSourceError(
      'source_data_inconsistent',
      `rankings[${index}].players must contain distinct participant slots`,
      true,
    )
  }

  const isCanonicalOrder =
    first.id < second.id || (first.id === second.id && first.username.localeCompare(second.username) < 0)

  return isCanonicalOrder ? [first, second] : [second, first]
}

function decodeIdentity(value: unknown, mode: LeaderboardMode, index: number): SourceLeaderboardIdentity {
  if (!Array.isArray(value)) {
    invalid(`rankings[${index}].players must be an array`)
  }

  const expectedCount = mode === '2v2' ? 2 : 1

  if (value.length !== expectedCount) {
    invalid(
      `rankings[${index}].players must contain exactly ${expectedCount} player object${expectedCount === 1 ? '' : 's'}`,
    )
  }

  const players = value.map((entry, playerIndex) => decodePlayer(entry, `rankings[${index}].players[${playerIndex}]`))

  if (mode === '2v2') {
    return { type: 'fixed-two-vs-two-team', players: canonicalTeam(players, index) }
  }

  const player = players[0]

  if (!player) {
    invalid(`rankings[${index}].players must contain one player`)
  }

  if (mode === '1v1') {
    return { type: 'one-vs-one-player', player }
  }

  if (mode === 'solo2v2') {
    return { type: 'solo-two-vs-two-player', player }
  }

  return { type: 'three-vs-three-player', player }
}

function decodeRow(value: unknown, mode: LeaderboardMode, index: number): SourceLeaderboardRow {
  if (!isObject(value)) {
    invalid(`rankings[${index}] must be an object`)
  }

  const region = typeof value.region === 'string' ? normalizeRegion(value.region) : value.region

  if (!isRegionalScope(region)) {
    invalid(`rankings[${index}].region must be a supported region`)
  }

  const tier = value.tier

  if (tier !== undefined && tier !== null && (typeof tier !== 'string' || tier.length < 1 || tier.length > 100)) {
    invalid(`rankings[${index}].tier must be a non-empty bounded string when present`)
  }

  const rating = requiredInteger(value.rating, `rankings[${index}].rating`, 0)
  const bestRating = requiredInteger(value.best_rating, `rankings[${index}].best_rating`, 0)
  // live V1 rows sometimes report a season peak below the current rating (several per deep US-E page range).
  // rejecting them cost whole 50-row pages, so the peak is raised to the current rating instead
  const peakRating = Math.max(bestRating, rating)
  const wins = requiredInteger(value.wins, `rankings[${index}].wins`, 0)
  const losses = requiredInteger(value.losses, `rankings[${index}].losses`, 0)

  if (wins + losses > 2_147_483_647) {
    invalid(`rankings[${index}] wins plus losses exceeds int32`)
  }

  return {
    identity: decodeIdentity(value.players, mode, index),
    rating,
    best_rating: peakRating,
    rank: requiredInteger(value.rank, `rankings[${index}].rank`, 1),
    wins,
    losses,
    region,
    tier: typeof tier === 'string' ? tier : null,
  }
}

export function decodeLeaderboardPage(
  value: unknown,
  expected: { mode: LeaderboardMode; region: RegionalLeaderboardScope; page: number },
): SourceLeaderboardPage {
  if (!leaderboardModes.includes(expected.mode)) {
    invalid(`unsupported leaderboard mode ${expected.mode}`)
  }

  if (!isObject(value)) {
    invalid('leaderboard response must be an object')
  }

  if (!Array.isArray(value.rankings)) {
    invalid('rankings must be an array')
  }

  if (value.rankings.length > leaderboardSourcePageSize) {
    invalid(`rankings cannot contain more than ${leaderboardSourcePageSize} rows`)
  }

  const totalPages = requiredInteger(value.total_pages, 'total_pages', 0)

  // empty regions report zero pages, e.g. after a season reset
  if (totalPages === 0 && value.rankings.length > 0) {
    invalid('total_pages 0 cannot contain rankings')
  }

  if (!Number.isSafeInteger(expected.page) || expected.page < 1 || expected.page > Math.max(1, totalPages)) {
    invalid(`requested page ${expected.page} exceeds total_pages ${totalPages}`, 'page_past_end')
  }

  return {
    rankings: value.rankings.map((row, index) => decodeRow(row, expected.mode, index)),
    totalPages,
  }
}

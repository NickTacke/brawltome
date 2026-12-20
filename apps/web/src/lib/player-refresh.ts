const RANKED_FRESHNESS_MS = 3_600_000
const CAREER_FRESHNESS_MS = 43_200_000

/** Upstream worker retries back off up to ~30s, so allow several retry rounds before giving up. */
export const PLAYER_REFRESH_MAX_WAIT_MS = 90_000

/** Polling interval when the refresh completion stream is unavailable (no EventSource, capped, or failing). */
export const PLAYER_REFRESH_FALLBACK_POLL_MS = 5_000
/** Safety-net polling while the completion stream is live; the stream wakes the page as soon as the refresh settles. */
export const PLAYER_REFRESH_PUSHED_POLL_MS = 15_000

export interface PlayerRefreshTimestamps {
  currentSeason?: { lastSuccessAt?: Date | string | null } | null
  career?: {
    lastSuccessAt?: Date | string | null
    snapshotSource?: 'v0-player-snapshot' | 'legacy-v2' | null
  } | null
}

export interface PendingPlayerSections {
  ranked: boolean
  stats: boolean
}

function timestamp(value: Date | string | null | undefined): number {
  if (!value) {
    return 0
  }

  const milliseconds = new Date(value).getTime()

  return Number.isFinite(milliseconds) ? milliseconds : 0
}

export function getPendingPlayerSections(
  player: PlayerRefreshTimestamps | null,
  now = Date.now(),
): PendingPlayerSections {
  if (!player) {
    return { ranked: true, stats: true }
  }

  const rankedUpdatedAt = timestamp(player.currentSeason?.lastSuccessAt)
  const careerUpdatedAt = timestamp(player.career?.lastSuccessAt)

  return {
    ranked: rankedUpdatedAt === 0 || now - rankedUpdatedAt > RANKED_FRESHNESS_MS,
    stats:
      player.career?.snapshotSource === 'legacy-v2' ||
      careerUpdatedAt === 0 ||
      now - careerUpdatedAt > CAREER_FRESHNESS_MS,
  }
}

/** The oldest successful section fetch, i.e. how outdated the profile could be. */
export function getPlayerDataUpdatedAt(player: PlayerRefreshTimestamps | null): Date | null {
  if (!player) {
    return null
  }

  const fetched = [timestamp(player.currentSeason?.lastSuccessAt), timestamp(player.career?.lastSuccessAt)].filter(
    (value) => value > 0,
  )

  return fetched.length > 0 ? new Date(Math.min(...fetched)) : null
}

export function hasCompletedPlayerRefresh(
  initial: PlayerRefreshTimestamps | null,
  next: PlayerRefreshTimestamps | null,
  pending: PendingPlayerSections,
): boolean {
  if (!next) {
    return false
  }

  const rankedAdvanced = timestamp(next.currentSeason?.lastSuccessAt) > timestamp(initial?.currentSeason?.lastSuccessAt)

  const careerAdvanced =
    timestamp(next.career?.lastSuccessAt) > timestamp(initial?.career?.lastSuccessAt) ||
    (initial?.career?.snapshotSource === 'legacy-v2' && next.career?.snapshotSource === 'v0-player-snapshot')

  return (!pending.ranked || rankedAdvanced) && (!pending.stats || careerAdvanced)
}

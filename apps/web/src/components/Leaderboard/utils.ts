import type {
  AccountPreferencesContract,
  AccountPreferencesUpdateContract,
  LeaderboardEntry as ContractLeaderboardEntry,
} from '@brawltome/contracts'
import { buildQueryString, parseEnum, parseInteger } from '../../lib/searchParams'

export const BRACKETS = [
  { id: '1v1', label: '1v1' },
  { id: '2v2', label: '2v2' },
  { id: 'solo2v2', label: 'Solo 2v2' },
  { id: '3v3', label: '3v3' },
] as const

export const REGIONS = [
  { id: 'all', label: 'Global' },
  { id: 'US-E', label: 'US-E' },
  { id: 'US-W', label: 'US-W' },
  { id: 'EU', label: 'Europe' },
  { id: 'SEA', label: 'SEA' },
  { id: 'AUS', label: 'AUS' },
  { id: 'BRZ', label: 'Brazil' },
  { id: 'JPN', label: 'Japan' },
  { id: 'ME', label: 'Middle East' },
  { id: 'SA', label: 'South Africa' },
] as const

export type BracketId = (typeof BRACKETS)[number]['id']
export type RegionId = (typeof REGIONS)[number]['id']

export const BRACKET_IDS = BRACKETS.map((b) => b.id) as readonly BracketId[]
export const REGION_IDS = REGIONS.map((r) => r.id) as readonly RegionId[]

export const PAGE_SIZE = 20
export const MAX_PAGE = 500
export const DEFAULT_LEADERBOARD_PREFERENCES: AccountPreferencesContract = {
  version: 2,
  leaderboardBracket: '1v1',
  leaderboardRegion: 'all',
  theme: 'neutral',
}

export interface LeaderboardFilters {
  bracket: BracketId
  region: RegionId
  page: number
}

export type TeamLeaderboardEntry = Extract<ContractLeaderboardEntry, { identity: { type: 'fixed-two-vs-two-team' } }>
export type SoloLeaderboardEntry = Exclude<ContractLeaderboardEntry, TeamLeaderboardEntry>
export type LeaderboardEntry = ContractLeaderboardEntry

export function isTeamEntry(entry: LeaderboardEntry): entry is TeamLeaderboardEntry {
  return entry.identity.type === 'fixed-two-vs-two-team'
}

export function parseLeaderboardSearchParams(
  params: URLSearchParams,
  preferences: AccountPreferencesContract = DEFAULT_LEADERBOARD_PREFERENCES,
): LeaderboardFilters {
  return {
    bracket: parseEnum(params.get('bracket'), BRACKET_IDS, preferences.leaderboardBracket),
    region: parseEnum(params.get('region'), REGION_IDS, preferences.leaderboardRegion),
    page: parseInteger(params.get('page'), { min: 1, max: MAX_PAGE, default: 1 }),
  }
}

// Saved preferences only fill in a bracket or region the URL leaves out, so while they load the leaderboard only
// has to wait when the URL does not already name both.
export function shouldWaitForPreferences(params: URLSearchParams, preferencesLoading: boolean): boolean {
  if (!preferencesLoading) {
    return false
  }

  const bracket = params.get('bracket')
  const region = params.get('region')

  const urlPinsScope =
    bracket !== null &&
    region !== null &&
    (BRACKET_IDS as readonly string[]).includes(bracket) &&
    (REGION_IDS as readonly string[]).includes(region)

  return !urlPinsScope
}

export function preferencesForLeaderboardUpdate(
  current: LeaderboardFilters,
  next: Partial<LeaderboardFilters>,
  signedIn: boolean,
): AccountPreferencesUpdateContract | null {
  if (!signedIn || (next.bracket === undefined && next.region === undefined)) {
    return null
  }

  const merged = { ...current, ...next }

  return {
    leaderboardBracket: merged.bracket,
    leaderboardRegion: merged.region,
  }
}

export function buildLeaderboardQueryString(filters: LeaderboardFilters): string {
  return buildQueryString({
    bracket: filters.bracket,
    region: filters.region,
    page: filters.page,
  })
}

export function playerHref(brawlhallaId: number): string | null {
  return Number.isSafeInteger(brawlhallaId) && brawlhallaId > 0 ? `/player/${brawlhallaId}` : null
}

export function snapshotNotice(status: 'fresh' | 'stale' | 'unavailable' | null): string | null {
  if (status === 'stale') {
    return null
  }

  if (status === 'unavailable') {
    return 'Leaderboard unavailable until the first validated collection succeeds.'
  }

  return null
}

export function getRankStyle(rank: number): string {
  if (rank === 1) {
    return 'text-yellow-500 font-black text-xl'
  }

  if (rank === 2) {
    return 'text-slate-400 font-black text-xl'
  }

  if (rank === 3) {
    return 'text-amber-700 font-black text-xl'
  }

  return 'text-muted-foreground font-mono'
}

export function leaderboardPageFeatures(
  currentPage: number,
  next: { bracket?: unknown; region?: unknown; page?: number },
): Array<'leaderboard.page_next' | 'leaderboard.page_depth_5plus'> {
  if (next.page === undefined || next.bracket !== undefined || next.region !== undefined) {
    return []
  }

  if (next.page <= currentPage) {
    return []
  }

  return currentPage < 5 && next.page >= 5
    ? ['leaderboard.page_next', 'leaderboard.page_depth_5plus']
    : ['leaderboard.page_next']
}

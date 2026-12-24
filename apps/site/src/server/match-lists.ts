import '@tanstack/react-start/server-only'
import type {
  MyMatchesContract,
  OlderMatchesContract,
  PlayerMatchesContract,
  RecentMatchesContract,
} from '@brawltome/contracts'
import {
  MAX_MATCHES_PER_PAGE,
  myMatchesSchema,
  olderMatchesSchema,
  playerMatchesSchema,
  recentMatchesSchema,
} from '@brawltome/contracts'
import type { ListFilter } from '../components/matches/matches-model'
import { readApi } from './api'

export type MatchListOptions = ListFilter & { cursor?: string | undefined }

// a session's record is only told once all of its matches are loaded, so the page asks for as many as it may
function pagePath(path: string, { cursor, queue, q }: MatchListOptions): string {
  const query = new URLSearchParams({ limit: String(MAX_MATCHES_PER_PAGE) })

  if (cursor) {
    query.set('cursor', cursor)
  }

  if (queue) {
    query.set('queue', queue)
  }

  if (q) {
    query.set('q', q)
  }

  return `${path}?${query}`
}

function visitorHeaders(sessionToken: string | undefined) {
  return sessionToken ? { headers: { 'x-visitor-session': sessionToken } } : {}
}

// the visitor's session decides whether they may see replays yet
export function loadRecentMatches(
  sessionToken: string | undefined,
  options: MatchListOptions = {},
): Promise<RecentMatchesContract> {
  const path = pagePath('/matches', options)

  return readApi(path, recentMatchesSchema, 'load recent matches', visitorHeaders(sessionToken))
}

export function loadMyMatches(sessionToken: string, options: MatchListOptions = {}): Promise<MyMatchesContract> {
  const path = pagePath('/me/matches', options)

  return readApi(path, myMatchesSchema, 'load your matches', visitorHeaders(sessionToken))
}

export function loadOlderMatches(sessionToken: string, options: MatchListOptions = {}): Promise<OlderMatchesContract> {
  const path = pagePath('/me/replays/older', options)

  return readApi(path, olderMatchesSchema, 'load your older replays', visitorHeaders(sessionToken))
}

// everyone may see these, so no visitor goes with it
export function loadPlayerMatches(
  playerId: number,
  { timeoutMs, ...options }: MatchListOptions & { timeoutMs?: number } = {},
): Promise<PlayerMatchesContract> {
  const path = pagePath(`/players/${playerId}/matches`, options)

  return readApi(path, playerMatchesSchema, `load matches of player ${playerId}`, timeoutMs ? { timeoutMs } : {})
}

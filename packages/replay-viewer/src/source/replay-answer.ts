import type { ReplayTimelineInput } from '@brawltome/replay-core'

// what @brawltome/api-client's getReplay answers, as much of it as the viewer reads. a partner's route passes it on
// as it is, so the viewer checks its outer shape before it trusts it

export type ReplayFailureReason =
  | 'patch-not-supported'
  | 'parse-failed'
  | 'expired'
  | 'no-timeline'
  | 'no-art'
  | 'art-failed'

export type ReplayPlayerInput = {
  slot: number
  side: number
  name: string
  legendDisplayName: string
  // the page's own portrait of the player: in the corner and the KO line over the head the match's art has, and in the
  // tile
  portraitUrl?: string | null
  // the picture of the player's tile, before the match and in it without its art. the corner and the KO line show it
  // only while they have neither a portrait nor a head
  tilePictureUrl?: string | null
  // the points the player ended a timed match with. the corner then counts up to them where the stocks stand
  score?: number | null
}

// the map's own file in the art store, which draws the level before the match's art is there
export type ReplayMapInput = { url: string; baseUrl: string }

export type ReplayMatchInput = {
  mapName: string
  queue: string | null
  isRanked: boolean
  hasTeams: boolean
  durationMs: number
  players: ReplayPlayerInput[]
  map?: ReplayMapInput | null
  // the map's background, for a match whose map file isn't known
  mapPictureUrl?: string | null
  // a picture of each weapon by its game name (Sword, Hammer, RocketLance and so on), which a portrait then holds
  weaponPictureUrls?: Record<string, string> | null
}

export type ReplayArtInput = { manifestUrl: string; baseUrl: string }

// a timeline before the art is there, or without it, plays the match with the players' portraits
export type ReplayAnswer =
  | { state: 'parsing'; id: string; match?: ReplayMatchInput }
  | { state: 'drawing'; id: string; match: ReplayMatchInput; timeline?: ReplayTimelineInput }
  | { state: 'ready'; id: string; match: ReplayMatchInput; timeline: ReplayTimelineInput; art: ReplayArtInput }
  | {
      state: 'failed'
      id: string
      reason: ReplayFailureReason
      match: ReplayMatchInput | null
      timeline?: ReplayTimelineInput
    }

// tilePictureOf is what the player's tile shows, or nothing when the page has no picture of them
export function tilePictureOf(player: ReplayPlayerInput): string | null | undefined {
  return player.tilePictureUrl ?? player.portraitUrl
}

export const failureReasons: readonly ReplayFailureReason[] = [
  'patch-not-supported',
  'parse-failed',
  'expired',
  'no-timeline',
  'no-art',
  'art-failed',
]

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isMatch(value: unknown): value is ReplayMatchInput {
  return isObject(value) && Array.isArray(value.players) && typeof value.durationMs === 'number'
}

function isTimeline(value: unknown): value is ReplayTimelineInput {
  return isObject(value) && Array.isArray(value.state) && isObject(value.positions) && typeof value.stepMs === 'number'
}

function isArt(value: unknown): value is ReplayArtInput {
  return isObject(value) && typeof value.manifestUrl === 'string' && typeof value.baseUrl === 'string'
}

function isFailureReason(value: unknown): value is ReplayFailureReason {
  return failureReasons.some((reason) => reason === value)
}

function readReady(id: string, value: Record<string, unknown>): ReplayAnswer | undefined {
  const { match, timeline, art } = value

  if (!isMatch(match) || !isTimeline(timeline) || !isArt(art)) {
    return undefined
  }

  return { state: 'ready', id, match, timeline, art }
}

// readReplayAnswer is the answer when the value has its shape, else undefined
export function readReplayAnswer(value: unknown): ReplayAnswer | undefined {
  if (!isObject(value) || typeof value.id !== 'string') {
    return undefined
  }

  const { id } = value

  const timeline = isTimeline(value.timeline) ? { timeline: value.timeline } : {}

  switch (value.state) {
    case 'parsing':
      return isMatch(value.match) ? { state: 'parsing', id, match: value.match } : { state: 'parsing', id }
    case 'drawing':
      return isMatch(value.match) ? { state: 'drawing', id, match: value.match, ...timeline } : undefined
    case 'ready':
      return readReady(id, value)

    case 'failed': {
      const match = isMatch(value.match) ? value.match : null
      const reason = isFailureReason(value.reason) ? value.reason : 'parse-failed'

      return { state: 'failed', id, reason, match, ...timeline }
    }

    default:
      return undefined
  }
}

export function isSettled(answer: ReplayAnswer): boolean {
  return answer.state === 'ready' || answer.state === 'failed'
}

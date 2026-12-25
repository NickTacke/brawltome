// a second or two of a real match, cut to one string: only what is drawn of the two players in it
import type { WantedAnimations } from '@brawltome/match-drawing'
import type { Rect, ReplayTimelineInput } from '@brawltome/replay-core'
import { momentUrl } from '../game-files'

export type Moment = {
  match: string
  // when it starts in the match
  atMs: number
  // the steps of its first and last hit
  hits: [number, number]
  // whether they were stunned at each step between the two
  stun: boolean[]
  // the part of the level it shows
  view: Rect
  // where its art is, from the game's address
  art: string
  // the animations in it, by the art's own numbers
  wanted: WantedAnimations[]
  timeline: ReplayTimelineInput
}

function isMoment(value: unknown): value is Moment {
  return (
    typeof value === 'object' &&
    value !== null &&
    ['match', 'hits', 'stun', 'view', 'art', 'wanted', 'timeline'].every((key) => key in value)
  )
}

export async function loadMoment(gameUrl: string, id: string, signal: AbortSignal): Promise<Moment> {
  const url = momentUrl(gameUrl, id)
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`)
  }

  const moment: unknown = await response.json()

  if (!isMoment(moment)) {
    throw new Error(`${url} holds no moment`)
  }

  return moment
}

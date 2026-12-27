import { timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'

// the run-up is seen as well as the swing, so a film that starts over does so with room to breathe
const runUpMs = 900
// past the last hit far enough to see where it sent them, and past a KO for the burst at the edge to be over. the match
// plays on until the cut: a picture that stands still at the end looks stuck
const afterHitMs = 1100
const afterKoMs = 1600

export type FilmPlan = { fromMs: number; toMs: number }

// what a film runs up to: the first hit, or what the clip halts on when that comes before it, as a dodge before its
// punish
function firstOf({ startMs, hits, haltMs }: Clip): number {
  const firstHitMs = startMs + (hits[0]?.offsetMs ?? 0)

  return Math.min(firstHitMs, haltMs ?? firstHitMs)
}

// the stretch of the match a film shows of a clip. past the match's own end there is only a picture that stands still
export function planOf(clip: Clip, matchEndMs = Infinity): FilmPlan {
  const { endMs, ko } = clip
  const seenMs = ko ? ko.timeMs + afterKoMs : endMs + afterHitMs

  return {
    fromMs: Math.max(firstOf(clip) - runUpMs, 0),
    toMs: Math.min(seenMs, matchEndMs),
  }
}

// as far as the replay itself goes
export function planIn({ source, timeline }: MatchReplay, clip: Clip): FilmPlan {
  return planOf(clip, timeOfStep(source, timeline.endStep))
}

export function landedAt({ startMs, hits }: Clip, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

// the moment of the match on show after some time has passed on the page: the match plays at its own speed
export function tick({ toMs }: FilmPlan, atMs: number, passedMs: number): number {
  return Math.min(atMs + passedMs, toMs)
}

export function isOver({ toMs }: FilmPlan, atMs: number): boolean {
  return atMs >= toMs
}

// how far through one showing the film is, from 0 to 1
export function progressOf({ fromMs, toMs }: FilmPlan, atMs: number): number {
  return Math.min(Math.max((atMs - fromMs) / (toMs - fromMs), 0), 1)
}

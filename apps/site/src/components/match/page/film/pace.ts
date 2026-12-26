import type { Clip } from '../clips/clip'

// the run-up is seen as well as the swing, so a film that starts over does so with room to breathe
const runUpMs = 900
// past the last hit far enough to see where it sent them, and past a KO for the burst at the edge to be over. the match
// plays on until the cut: a picture that stands still at the end looks stuck
const afterHitMs = 1100
const afterKoMs = 900

export type FilmPlan = { fromMs: number; toMs: number }

function firstHitOf({ startMs, hits }: Clip): number {
  return startMs + (hits[0]?.offsetMs ?? 0)
}

// the stretch of the match a film shows of a clip
export function planOf(clip: Clip): FilmPlan {
  const { endMs, ko } = clip

  return {
    fromMs: Math.max(firstHitOf(clip) - runUpMs, 0),
    toMs: ko ? ko.timeMs + afterKoMs : endMs + afterHitMs,
  }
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

import type { Clip } from '../clips/clip'
import type { StoryMoment } from '../match-story'

// where the replay is in the match's moments: the last one begun, and how many of its hits have landed
export type MomentProgress = { index: number; landed: number }

// one that begins before the replay has halted on another waits its turn behind it
export function progressAt(moments: StoryMoment[], timeMs: number, stop: number | null = null): MomentProgress {
  const begun = moments.findLastIndex((moment) => moment.startMs <= timeMs)
  const index = stop === null ? begun : Math.min(begun, stop)
  const moment = moments[index]

  if (!moment) {
    return { index: -1, landed: 0 }
  }

  return { index, landed: moment.hits.filter((hit) => moment.startMs + hit.offsetMs <= timeMs).length }
}

// the next or previous moment of a list, seen from one that may not be in it
export function neighbourOf(shown: StoryMoment[], from: number, direction: -1 | 1): StoryMoment | null {
  const found =
    direction === 1 ? shown.find((moment) => moment.index > from) : shown.findLast((moment) => moment.index < from)

  return found ?? null
}

const sameStartMs = 60

// a mark's clip is one of the list's moments when they are about the same KO, or when their first hits are the same, on
// the same player. a clip can begin before its first hit
export function momentOf(moments: StoryMoment[], { attacker, startMs, slots, hits, ko }: Clip): StoryMoment | null {
  const firstHitMs = startMs + (hits[0]?.offsetMs ?? 0)

  const byKo = ko && moments.find((moment) => moment.ko === ko)

  if (byKo) {
    return byKo
  }

  const byHit = moments.find(
    (moment) =>
      moment.attacker === attacker &&
      slots.includes(moment.victim) &&
      Math.abs(moment.startMs - firstHitMs) < sameStartMs,
  )

  return byHit ?? null
}

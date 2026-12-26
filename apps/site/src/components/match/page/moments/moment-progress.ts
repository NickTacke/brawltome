import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import type { StoryMoment } from '../match-story'

// what was asked of the replay: the moment it is on its way to, the one it halts on, and the last one it was put on
export type Place = { target: number | null; stop: number | null; placed: number | null }

// where the replay is in the match's moments: the current one, and how many of its hits have landed
export type MomentProgress = { index: number; landed: number }

const nowhere: Place = { target: null, stop: null, placed: null }

// one hit can begin two openings, and the next can begin a frame later. each has its turn, so none of them only blinks
const leastShownMs = 250

function landedBy({ startMs, hits }: StoryMoment, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

export function lastBegunAt(moments: StoryMoment[], timeMs: number): number {
  return moments.findLastIndex((moment) => moment.startMs <= timeMs)
}

// the last one begun, once the one before it has had its turn. the one the replay was put on has its turn for as long
// as it is played, also once another has begun
function lastShownAt(moments: StoryMoment[], timeMs: number, placed: number | null): number {
  const asked = placed === null ? undefined : moments[placed]
  const isPlayedFrom = asked !== undefined && timeMs >= asked.startMs
  let index = isPlayedFrom ? asked.index : -1
  let freeMs = isPlayedFrom ? Math.max(asked.endMs, asked.startMs + leastShownMs) : -Infinity

  for (const { startMs } of moments.slice(index + 1)) {
    const shownMs = Math.max(startMs, freeMs)

    if (shownMs > timeMs) {
      break
    }

    index += 1
    freeMs = shownMs + leastShownMs
  }

  return index
}

// the one asked for from the start of its run-up. one that begins before the replay has halted on another waits its
// turn behind it
function currentAt(moments: StoryMoment[], timeMs: number, { target, stop, placed }: Place): number {
  if (target !== null) {
    return target
  }

  return stop === null ? lastShownAt(moments, timeMs, placed) : Math.min(lastBegunAt(moments, timeMs), stop)
}

// only ever one at a time, also where a fight begins while another goes on: with more lit, the list flickers
export function progressAt(moments: StoryMoment[], timeMs: number, place: Place = nowhere): MomentProgress {
  const index = currentAt(moments, timeMs, place)
  const current = moments[index]

  return { index, landed: current ? landedBy(current, timeMs) : 0 }
}

// the next or previous moment of a list, seen from one that may not be in it
export function neighbourOf(shown: StoryMoment[], from: number, direction: -1 | 1): StoryMoment | null {
  const found =
    direction === 1 ? shown.find((moment) => moment.index > from) : shown.findLast((moment) => moment.index < from)

  return found ?? null
}

const sameStartMs = 60

// a mark's clip is one of the list's moments when they are about the same KO, or when their first hits are the same, on
// the same player. a clip can begin before its first hit, and one of a string on two enemies can halt before the KO's
// own moment begins
export function momentOf(moments: StoryMoment[], clip: Clip): StoryMoment | null {
  const { attacker, startMs, slots, hits, ko } = clip
  const firstHitMs = startMs + (hits[0]?.offsetMs ?? 0)

  const byKo = ko && moments.find((moment) => moment.ko === ko && moment.startMs <= haltOf(clip) + sameStartMs)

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

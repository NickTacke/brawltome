import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import type { StoryMoment } from '../match-story'

// where the replay is in the match's moments: the last one begun, and how many hits have landed of each one being played
export type MomentProgress = { index: number; landed: ReadonlyMap<number, number> }

// one hit can begin two openings, and the next can begin a frame later, so each is shown long enough to be seen
const leastShownMs = 600

// one that begins before the replay has halted on another waits its turn behind it
export function indexAt(moments: StoryMoment[], timeMs: number, stop: number | null = null): number {
  const begun = moments.findLastIndex((moment) => moment.startMs <= timeMs)

  return stop === null ? begun : Math.min(begun, stop)
}

function landedBy({ startMs, hits }: StoryMoment, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

// with more than two players a fight can begin while another goes on, and then both are being played. one the replay
// halts on is played alone
export function progressAt(moments: StoryMoment[], timeMs: number, stop: number | null = null): MomentProgress {
  const index = indexAt(moments, timeMs, stop)

  const isGoingOn = ({ startMs, endMs }: StoryMoment) =>
    stop === null && timeMs < Math.max(endMs, startMs + leastShownMs)

  const played = moments.slice(0, index + 1).filter((moment) => moment.index === index || isGoingOn(moment))

  return { index, landed: new Map(played.map((moment) => [moment.index, landedBy(moment, timeMs)])) }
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

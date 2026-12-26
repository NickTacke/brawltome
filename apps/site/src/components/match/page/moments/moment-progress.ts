import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import type { StoryMoment } from '../match-story'

// what was asked of the replay: the moment it is on its way to, the one it halts on, and the last one that was opened
export type Place = { target: number | null; stop: number | null; opened: number | null }

// where the replay is in the match's moments: the current one, and how many hits have landed of each one being played
export type MomentProgress = { index: number; landed: ReadonlyMap<number, number> }

const nowhere: Place = { target: null, stop: null, opened: null }

// one hit can begin two openings, and the next can begin a frame later, so each is shown long enough to be seen
const leastShownMs = 600

function landedBy({ startMs, hits }: StoryMoment, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

// the one asked for from the start of its run-up, and for as long as it is played also once another has begun. else the
// last one begun, where one that begins before the replay has halted on another waits its turn behind it
function currentOf(begun: number, played: StoryMoment[], { target, opened }: Place): number {
  const isOpenedPlayed = played.some(({ index }) => index === opened)

  return target ?? (opened !== null && isOpenedPlayed ? opened : begun)
}

// with more than two players a fight can begin while another goes on, and then both are being played. one the replay
// halts on is played alone
export function progressAt(moments: StoryMoment[], timeMs: number, place: Place = nowhere): MomentProgress {
  const { stop } = place
  const lastBegun = moments.findLastIndex((moment) => moment.startMs <= timeMs)
  const begun = stop === null ? lastBegun : Math.min(lastBegun, stop)

  const isGoingOn = ({ startMs, endMs }: StoryMoment) =>
    stop === null && timeMs < Math.max(endMs, startMs + leastShownMs)

  const played = moments.slice(0, begun + 1).filter(isGoingOn)
  const index = currentOf(begun, played, place)
  const lit = moments.filter((moment) => moment.index === index || played.includes(moment))

  return { index, landed: new Map(lit.map((moment) => [moment.index, landedBy(moment, timeMs)])) }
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

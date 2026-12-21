import type { Clip } from '../clips/clip'
import type { StoryMoment } from '../match-story'

// where the replay is in the match's moments: the last one begun, and how many of its hits have landed
export type MomentProgress = { index: number; landed: number }

// one that begins before the replay has halted after another waits its turn behind it
export function progressAt(moments: StoryMoment[], timeMs: number, stop: number | null = null): MomentProgress {
  const begun = moments.findLastIndex((moment) => moment.startMs <= timeMs)
  const index = stop === null ? begun : Math.min(begun, stop)
  const moment = moments[index]

  if (!moment) {
    return { index: -1, landed: 0 }
  }

  return { index, landed: moment.hits.filter((hit) => moment.startMs + hit.offsetMs <= timeMs).length }
}

export type MomentFilter = { slot: number | null; isKosOnly: boolean }

export function isShown(moment: StoryMoment, filter: MomentFilter): boolean {
  const isOfPlayer = filter.slot === null || moment.attacker === filter.slot

  return isOfPlayer && (!filter.isKosOnly || moment.ko !== null)
}

// the next or previous moment of a list, seen from one that may not be in it
export function neighbourOf(shown: StoryMoment[], from: number, direction: -1 | 1): StoryMoment | null {
  const found =
    direction === 1 ? shown.find((moment) => moment.index > from) : shown.findLast((moment) => moment.index < from)

  return found ?? null
}

const sameStartMs = 60

function clipStartOf({ hits, startMs, ko }: StoryMoment): number {
  return hits.length > 0 ? startMs : (ko?.flightFromMs ?? 0)
}

// a mark's clip is one of the list's moments when they begin together, on the same player
export function momentOf(moments: StoryMoment[], { attacker, startMs, slots }: Clip): StoryMoment | null {
  const found = moments.find(
    (moment) =>
      moment.attacker === attacker &&
      slots.includes(moment.victim) &&
      Math.abs(clipStartOf(moment) - startMs) < sameStartMs,
  )

  return found ?? null
}

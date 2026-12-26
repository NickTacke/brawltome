import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'
import { haltOfFall, isFall, killingHitsOf } from '../match-story'

// a stretch of the match a figure stands for: what a film plays, and the replay on a press
export type Clip = {
  key: string
  // the first hit, or what led to it
  startMs: number
  // the last hit, or the KO it led to
  endMs: number
  // who has to be in the picture
  slots: number[]
  attacker: number | null
  hits: StoryHit[]
  damage: number
  ko: StoryKo | null
  // where the replay halts when that isn't the first hit
  haltMs?: number
}

// the hit a clip is about, which the replay halts on
export function haltOf({ startMs, hits, haltMs }: Clip): number {
  return haltMs ?? startMs + (hits[0]?.offsetMs ?? 0)
}

export function clipOfOpening(story: MatchStory, opening: StoryOpening): Clip {
  const ko = story.kos.find((entry) => entry.opening === opening) ?? null

  return {
    key: `opening-${opening.index}`,
    startMs: opening.startMs,
    endMs: ko?.timeMs ?? opening.endMs,
    slots: [opening.attacker, opening.target],
    attacker: opening.attacker,
    hits: opening.hits,
    damage: opening.damage,
    ko,
  }
}

// an opening on to the KO that came of it, also one so late that no opening is credited with it
export function clipToKo(story: MatchStory, opening: StoryOpening, ko: StoryKo | null): Clip {
  const clip = clipOfOpening(story, opening)

  return ko ? { ...clip, ko, endMs: ko.timeMs } : clip
}

// a KO from the opening that led to it, or from the hit alone when none is credited. it is about the hit that sent them
// out, or the fall when there was none
export function clipOfKo(story: MatchStory, ko: StoryKo): Clip {
  const haltMs = isFall(ko) ? haltOfFall(ko) : ko.flightFromMs

  if (ko.opening) {
    return { ...clipOfOpening(story, ko.opening), haltMs }
  }

  return {
    key: `ko-${ko.victim}-${ko.timeMs}`,
    startMs: ko.flightFromMs,
    endMs: ko.timeMs,
    slots: ko.killer === null ? [ko.victim] : [ko.killer, ko.victim],
    attacker: ko.killer,
    hits: killingHitsOf(ko),
    damage: 0,
    ko,
    haltMs,
  }
}

type LoneHit = {
  timeMs: number
  // when its last hit landed, for a move that hits more than once
  lastMs: number
  attacker: number
  target: number
  code: string
  weapon: string
  damage: number
}

// a hit that belongs to no opening, such as one on a teammate
export function clipOfHit({ timeMs, lastMs, attacker, target, code, weapon, damage }: LoneHit): Clip {
  return {
    key: `hit-${attacker}-${timeMs}-${code}`,
    startMs: timeMs,
    endMs: lastMs,
    slots: [attacker, target],
    attacker,
    hits: [{ code, weapon, damage, offsetMs: 0, isTrue: false }],
    damage,
    ko: null,
  }
}

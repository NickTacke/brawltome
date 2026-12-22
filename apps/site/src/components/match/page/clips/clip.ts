import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'
import { killingHitsOf } from '../match-story'

// a stretch of the match a figure stands for: what the mini player loops and the replay plays on a click
export type Clip = {
  key: string
  // the first hit
  startMs: number
  // the last hit, or the KO it led to
  endMs: number
  // who has to be in the picture
  slots: number[]
  attacker: number | null
  hits: StoryHit[]
  damage: number
  ko: StoryKo | null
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

// a KO from the opening that led to it, or from the hit alone when none is credited
export function clipOfKo(story: MatchStory, ko: StoryKo): Clip {
  if (ko.opening) {
    return clipOfOpening(story, ko.opening)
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
  }
}

// how much is seen before the first hit, and after the last or the KO
const leadInMs = 800
const holdMs = 550

export function loopOf(clip: Clip): { fromMs: number; toMs: number } {
  return { fromMs: Math.max(clip.startMs - leadInMs, 0), toMs: clip.endMs + holdMs }
}

export function landedAt({ startMs, hits }: Clip, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

import type { Lead } from '@brawltome/contracts'
import type { Clip } from '../clips/clip'
import type { StoryHit, StoryKo, StoryMoment } from '../match-story'
import { saidHitsOf } from '../match-story'

// the moment the replay is on, as the picture says it: whose string, what it answered, and what it came to
export type Called = {
  startMs: number
  // the last hit, or the KO it led to
  endMs: number
  attacker: number | null
  // null for a clip that is none of the match's moments, where nobody knows what led to it
  victim: number | null
  lead: Lead | null
  hits: StoryHit[]
  damage: number
  ko: StoryKo | null
}

// a set of moments the replay is stepped through, and what can be done from the one it is on
export type StepRun = {
  title: string
  // which of its group it is, null when it is the only one
  place: { index: number; count: number } | null
  called: Called
  // on to the next one, or out of the set where there is none
  onward: { label: string; keyName: string | null; go: () => void }
  again: () => void
  // null for a set of one. it stays where it is at the first one, where it has nowhere to go
  previous: { isOn: boolean; go: () => void } | null
  // out of the set at any time. null where going on does that already
  leave: { label: string; go: () => void } | null
}

// the title with the place in it, in words
export function saidOf({ title, place }: StepRun): string {
  return place ? `${title} ${place.index + 1}/${place.count}` : title
}

export function calledOfMoment(moment: StoryMoment): Called {
  const { startMs, endMs, attacker, victim, lead, damage, ko } = moment

  return { startMs, endMs, attacker, victim, lead, hits: saidHitsOf(moment), damage, ko }
}

// a clip made of a moment begins a little before it, with what led to it
export function calledOfClip(clip: Clip, moments: StoryMoment[]): Called {
  const { startMs, endMs, attacker, hits, damage, ko } = clip
  const moment = moments.find(({ key }) => `moment-${key}` === clip.key)

  return { startMs, endMs, attacker, victim: moment?.victim ?? null, lead: moment?.lead ?? null, hits, damage, ko }
}

// who the picture shows beside the string: who landed it, or who fell where nobody did
export function actorOf({ attacker, ko }: Called): number | null {
  return attacker ?? ko?.victim ?? null
}

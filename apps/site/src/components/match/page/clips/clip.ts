import type { HabitMoment, Stock } from '@brawltome/contracts'
import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'
import { killingHitsOf } from '../match-story'

// a stretch of the match a figure stands for: what the mini player loops and the replay plays on a click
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
  // said in place of the hits when there are none
  label: string | null
}

// a stock that never ended is shown in its last moments
const stillUpMs = 2500

// the replay and the insights can place one hit a few steps apart
export const sameHitMs = 60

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
    label: null,
  }
}

// an opening from a hit in the middle of it to its end
function clipFrom(story: MatchStory, opening: StoryOpening, fromMs: number): Clip {
  const hits = opening.hits
    .map((hit) => ({ ...hit, offsetMs: opening.startMs + hit.offsetMs - fromMs }))
    .filter((hit) => hit.offsetMs >= -sameHitMs)
    .map((hit) => ({ ...hit, offsetMs: Math.max(hit.offsetMs, 0) }))

  return {
    ...clipOfOpening(story, opening),
    key: `opening-${opening.index}-${fromMs}`,
    startMs: fromMs,
    hits,
    damage: hits.reduce((total, hit) => total + hit.damage, 0),
  }
}

// the openings a player was in, by a hit as the replay places it
function openingsAt(story: MatchStory, attacker: number, timeMs: number): StoryOpening[] {
  return story.openings.filter(
    (entry) => entry.attacker === attacker && entry.startMs - sameHitMs <= timeMs && timeMs <= entry.endMs + sameHitMs,
  )
}

// a string read from the replay, by its first hit; null when the insights hold no opening there
export function clipOfString(story: MatchStory, attacker: number, startMs: number): Clip | null {
  const [opening] = openingsAt(story, attacker, startMs)

  return opening ? clipFrom(story, opening, startMs) : null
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
    label: null,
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
    label: null,
  }
}

type Swing = Omit<LoneHit, 'target' | 'lastMs'> & { target: number | null }

// one attack pressed: a hit plays on to the end of its string or the KO, and a miss shows only who swung
export function clipOfSwing(story: MatchStory, swing: Swing): Clip {
  const { timeMs, attacker, target, code } = swing

  if (target === null) {
    const alone = { slots: [attacker], hits: [], damage: 0, ko: null, label: `${code} missed` }

    return { ...alone, key: `miss-${attacker}-${timeMs}-${code}`, startMs: timeMs, endMs: timeMs, attacker }
  }

  const opening = openingsAt(story, attacker, timeMs).find((entry) => entry.target === target)

  return opening ? clipFrom(story, opening, timeMs) : clipOfHit({ ...swing, target, lastMs: timeMs })
}

export function clipOfLastMoments(stock: Stock): Clip {
  return {
    key: `up-${stock.slot}`,
    startMs: Math.max(stock.endMs - stillUpMs, stock.startMs),
    endMs: stock.endMs,
    slots: [stock.slot],
    attacker: null,
    hits: [],
    damage: 0,
    ko: null,
    label: 'Still up',
  }
}

// a habit and what it was punished with, or only its cost when no opening holds that
export function clipOfHabit(story: MatchStory, moment: HabitMoment, slot: number, punish: StoryOpening | null): Clip {
  const key = `habit-${slot}-${moment.timeMs}`

  if (!punish) {
    const { timeMs, costDamage } = moment
    const alone = { slots: [slot], attacker: null, hits: [], damage: costDamage, ko: null, label: 'Punished' }

    return { ...alone, key, startMs: timeMs, endMs: timeMs }
  }

  const whole = clipOfOpening(story, punish)
  // a habit in the middle of a string plays from there
  const startMs = Math.max(Math.min(moment.timeMs, whole.endMs), 0)
  const hits = punish.hits.map((hit) => ({ ...hit, offsetMs: punish.startMs + hit.offsetMs - startMs }))

  return { ...whole, key, startMs, hits, damage: moment.costDamage }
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

import type { HabitMoment } from '@brawltome/contracts'
import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'
import { killingHitsOf, koAfter } from '../match-story'
import type { DroppedFollowUp } from '../strings/dropped-follow-ups'
import type { LandedString } from '../strings/landed-strings'
import type { StringRun } from '../strings/string-run'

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

// a string read from the replay
export function clipOfRun(story: MatchStory, run: StringRun): Clip {
  const { attacker, startMs, endMs, targets, hits, damage } = run
  const last = run.kos.at(-1)
  const ko = story.kos.find(({ victim, timeMs }) => victim === last?.victim && timeMs === last.timeMs) ?? null

  return {
    key: `string-${attacker}-${startMs}`,
    startMs,
    endMs: ko?.timeMs ?? endMs,
    slots: [attacker, ...targets],
    attacker,
    hits,
    damage,
    ko,
    label: null,
  }
}

// a string on to the attack after it that should have landed
export function clipOfDrop(story: MatchStory, { run, hitMs }: DroppedFollowUp): Clip {
  const clip = clipOfRun(story, run)

  return { ...clip, key: `dropped-${clip.key}`, endMs: Math.max(clip.endMs, hitMs) }
}

// an opening on to the KO that came of it, also one so late that no opening is credited with it
export function clipToKo(story: MatchStory, opening: StoryOpening, ko: StoryKo | null): Clip {
  const clip = clipOfOpening(story, opening)

  return ko ? { ...clip, ko, endMs: ko.timeMs } : clip
}

// the stocks a string took, the last one out last
export function kosOfString(story: MatchStory, { openings }: LandedString): StoryKo[] {
  return openings
    .flatMap((opening) => koAfter(story, opening) ?? [])
    .toSorted((left, right) => left.timeMs - right.timeMs)
}

// a string on every enemy it hit, on to the KO that came of it
export function clipOfString(story: MatchStory, string: LandedString): Clip | null {
  const [opening] = string.openings

  if (!opening) {
    return null
  }

  const clip = clipToKo(story, opening, kosOfString(story, string).at(-1) ?? null)
  const lastHitMs = opening.startMs + (string.hits.at(-1)?.offsetMs ?? 0)

  return {
    ...clip,
    endMs: Math.max(clip.endMs, lastHitMs),
    slots: [...new Set([opening.attacker, ...string.openings.map(({ target }) => target)])],
    hits: string.hits,
    damage: string.damage,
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

// an opening from a hit in the middle of it to its end
function clipFrom(story: MatchStory, opening: StoryOpening, fromMs: number): Clip {
  const hits = opening.hits
    .map((hit) => ({ ...hit, offsetMs: opening.startMs + hit.offsetMs - fromMs }))
    .filter((hit) => hit.offsetMs >= 0)

  const damage = hits.reduce((total, hit) => total + hit.damage, 0)

  return { ...clipOfOpening(story, opening), key: `opening-${opening.index}-${fromMs}`, startMs: fromMs, hits, damage }
}

type Swing = {
  timeMs: number
  attacker: number
  // every enemy it hit, and those whose stocks it took, the last one out last
  targets: number[]
  victims: number[]
  code: string
  weapon: string
  damage: number
}

// one attack pressed: a hit plays on to the end of its string or the KO, and a miss shows only who swung
export function clipOfSwing(story: MatchStory, swing: Swing): Clip {
  const { timeMs, attacker, targets, victims, code } = swing
  const victim = victims.at(-1)
  const target = victim ?? targets[0]

  if (target === undefined) {
    const alone = { slots: [attacker], hits: [], damage: 0, ko: null, label: `${code} missed` }

    return { ...alone, key: `miss-${attacker}-${timeMs}-${code}`, startMs: timeMs, endMs: timeMs, attacker }
  }

  const opening = story.openings.find(
    (entry) =>
      entry.attacker === attacker && entry.target === target && entry.startMs <= timeMs && timeMs <= entry.endMs,
  )

  const clip = opening ? clipFrom(story, opening, timeMs) : clipOfHit({ ...swing, target, lastMs: timeMs })
  const ko = story.kos.find((entry) => entry.victim === victim && entry.timeMs >= timeMs) ?? null

  return { ...clip, slots: [attacker, ...targets], ko: clip.ko ?? ko, endMs: ko?.timeMs ?? clip.endMs }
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

// the hit that takes a stock is over in a blink, so it goes by slowly
const slowPace = 0.3
const slowBeforeMs = 90
const slowAfterMs = 170

// how fast a clip runs at a moment, where 1 is the match's own speed
export function paceAt({ ko }: Clip, timeMs: number): number {
  const isAtKill = ko !== null && timeMs >= ko.flightFromMs - slowBeforeMs && timeMs <= ko.flightFromMs + slowAfterMs

  return isAtKill ? slowPace : 1
}

export function landedAt({ startMs, hits }: Clip, timeMs: number): number {
  return hits.filter((hit) => startMs + hit.offsetMs <= timeMs).length
}

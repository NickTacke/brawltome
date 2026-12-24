import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { FightMoment } from './moments'
import { lastOf } from './moments'

// a part of the match, in steps
export type Stretch = { fromStep: number; toStep: number }

const clipMs = 10_000
const shortestMs = 1000
// a timeline ends on the last KO, and the game shows two seconds more
const endHoldMs = 2000
const mostBitsPerSec = 4_000_000
// with less, a longer clip would look worse and still be too big
const leastClipBitsPerSec = 2_500_000
// an encoder refuses to work with next to nothing
const leastBitsPerSec = 100_000
// what Discord takes without Nitro, and the most it shows a player for
const freeDiscordBytes = 20_000_000
const playableBytes = 100_000_000
// an encoder can go over the bitrate it was given
const aimedShare = 0.9

export function wholeMatchOf({ startStep, endStep }: Timeline): Stretch {
  return { fromStep: startStep, toStep: endStep }
}

// a clip to start from, and the moment it is about when it has one
export type StartingClip = { stretch: Stretch; about: FightMoment | null }

// what is seen before the first hit and after the KO
const leadInMs = 3000
const holdMs = 2000
// people stop this long after the KO they want to keep
const justSeenMs = 12_000
const longestAboutMs = 30_000
// a string that is still landing is let to its end
const landingHoldMs = 1000

// a KO that follows while the last one is still shown is part of the clip, which would end right on it
function endOfTrade(knockouts: FightMoment[], first: number, steps: number): number {
  return knockouts
    .map(({ endStep }) => endStep)
    .sort((left, right) => left - right)
    .reduce((end, step) => (step > end && step <= end + steps ? step : end), first)
}

function aroundKnockout(timeline: Timeline, knockouts: FightMoment[], about: FightMoment): StartingClip {
  const stepsIn = (ms: number) => ms / stepMsOf(timeline)
  const hold = stepsIn(holdMs)
  const longest = stepsIn(longestAboutMs)
  const firstStep = about.firstStep - stepsIn(leadInMs)
  // a long clip gives up what follows its KO before it gives up what led to it
  const lastStep = Math.max(firstStep + longest, about.endStep + hold)
  const toStep = Math.min(endOfTrade(knockouts, about.endStep, hold) + hold, lastStep)
  const fromStep = Math.max(firstStep, toStep - longest)

  return { stretch: withinMatch(timeline, { fromStep, toStep }), about }
}

// clipAt is the clip someone at a step most likely wants: the KO they are watching or just saw, the first one before the
// match has begun, and else the ten seconds up to there, with a string that is landing seen to its end
export function clipAt(timeline: Timeline, step: number, moments: FightMoment[] = []): StartingClip {
  const { startStep, endStep } = timeline
  const stepsIn = (ms: number) => ms / stepMsOf(timeline)
  const knockouts = moments.filter(({ isKnockout }) => isKnockout)

  const seen = lastOf(knockouts, ({ firstStep, endStep: koStep }) => {
    return firstStep <= step + 1 && step <= koStep + stepsIn(justSeenMs)
  })

  const about = seen ?? (step <= startStep ? knockouts[0] : undefined)

  if (about) {
    return aroundKnockout(timeline, knockouts, about)
  }

  const landing = lastOf(moments, (moment) => moment.firstStep <= step + 1 && step <= moment.endStep)
  const until = landing ? landing.endStep + stepsIn(landingHoldMs) : step
  const steps = stepsIn(clipMs)
  const toStep = Math.min(endStep, Math.max(Math.round(until), startStep + steps))

  return { stretch: { fromStep: Math.max(startStep, toStep - steps), toStep }, about: landing ?? null }
}

// the line shows this much round a clip, so there is room to drag its ends
const windowClips = 3
const shortestWindowMs = 20_000
// a clip that still has this share of the line on either side stays where it is
const leastRoom = 0.12
// on a line longer than the shortest, one with less than this of it is too small to see well
const leastShare = 0.2

function hasRoom(timeline: Timeline, { fromStep, toStep }: Stretch, window: Stretch): boolean {
  const steps = window.toStep - window.fromStep
  const room = steps * leastRoom
  const isFreeBefore = fromStep - window.fromStep >= room || window.fromStep <= timeline.startStep
  const isFreeAfter = window.toStep - toStep >= room || window.toStep >= timeline.endStep
  const isInside = fromStep >= window.fromStep && toStep <= window.toStep
  const isShortest = steps <= shortestWindowMs / stepMsOf(timeline)

  return isInside && isFreeBefore && isFreeAfter && (isShortest || toStep - fromStep >= steps * leastShare)
}

// windowOf is the part of the match the seek line shows while a clip is picked: the clip in the middle, or the window
// there was while the clip still has room in it, so the line only moves when it has to
export function windowOf(timeline: Timeline, clip: Stretch, current?: Stretch): Stretch {
  if (current && hasRoom(timeline, clip, current)) {
    return current
  }

  const whole = timeline.endStep - timeline.startStep
  const wanted = Math.max((clip.toStep - clip.fromStep) * windowClips, shortestWindowMs / stepMsOf(timeline))
  const steps = Math.min(wanted, whole)
  const middle = (clip.fromStep + clip.toStep) / 2

  return movedTo(timeline, { fromStep: 0, toStep: steps }, middle - steps / 2)
}

// movedTo is a stretch of the same length that begins at a step, or as near to it as the match goes
export function movedTo(timeline: Timeline, { fromStep, toStep }: Stretch, step: number): Stretch {
  const steps = toStep - fromStep
  const from = Math.min(Math.max(step, timeline.startStep), Math.max(timeline.endStep - steps, timeline.startStep))

  return { fromStep: from, toStep: from + steps }
}

const within = (step: number, least: number, most: number) => Math.round(Math.min(Math.max(step, least), most))

// clampedTo keeps a clip inside the match and at least a second long, giving way at the end that moved
export function clampedTo(timeline: Timeline, wanted: Stretch, current: Stretch): Stretch {
  const { startStep, endStep } = timeline
  const shortest = Math.min(shortestMs / stepMsOf(timeline), endStep - startStep)

  if (wanted.fromStep === current.fromStep) {
    const fromStep = within(wanted.fromStep, startStep, endStep - shortest)

    return { fromStep, toStep: within(wanted.toStep, fromStep + shortest, endStep) }
  }

  const toStep = within(wanted.toStep, startStep + shortest, endStep)

  return { fromStep: within(wanted.fromStep, startStep, toStep - shortest), toStep }
}

// movedClip is a clip that was moved: one that kept its length keeps it at the ends of the match too, and any other
// gives way at the end that moved. one that is moved whole begins inside the limit
export function movedClip(timeline: Timeline, wanted: Stretch, current: Stretch, limit?: Stretch): Stretch {
  const longerBy = wanted.toStep - wanted.fromStep - (current.toStep - current.fromStep)
  const isMovedWhole = Math.abs(longerBy) < 0.5

  if (!isMovedWhole) {
    return clampedTo(timeline, wanted, current)
  }

  const { fromStep, toStep } = limit ?? wholeMatchOf(timeline)
  const start = Math.min(Math.max(wanted.fromStep, fromStep), toStep)

  return clampedTo(timeline, movedTo(timeline, wanted, start), current)
}

// withinMatch is a stretch a page asked for, kept inside the match and at least a second long
export const withinMatch = (timeline: Timeline, wanted: Stretch): Stretch => clampedTo(timeline, wanted, wanted)

// videoMsOf is how long the video of a stretch is
export function videoMsOf(timeline: Timeline, { fromStep, toStep }: Stretch): number {
  return (toStep - fromStep) * stepMsOf(timeline) + (toStep >= timeline.endStep ? endHoldMs : 0)
}

const bitsPerSecToFill = (bytes: number, videoMs: number) => (bytes * aimedShare * 8000) / videoMs

export function mostBytesFor(videoMs: number): number {
  const fitsFree = bitsPerSecToFill(freeDiscordBytes, videoMs) >= leastClipBitsPerSec

  return fitsFree ? freeDiscordBytes : playableBytes
}

export function bitsPerSecFor(videoMs: number, mostBytes: number): number {
  return Math.max(leastBitsPerSec, Math.min(mostBitsPerSec, bitsPerSecToFill(mostBytes, videoMs)))
}

// lowerBitsPerSec is what would have fitted, for an encoder that made more bytes than it was asked for
export function lowerBitsPerSec(bitsPerSec: number, madeBytes: number, mostBytes: number): number {
  return Math.max(leastBitsPerSec, (bitsPerSec * mostBytes * aimedShare) / madeBytes)
}

export function megabytesOf(videoMs: number): number {
  return (bitsPerSecFor(videoMs, mostBytesFor(videoMs)) * videoMs) / 8e9
}

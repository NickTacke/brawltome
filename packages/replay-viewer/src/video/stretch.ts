import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'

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

// clipAt is the ten seconds up to a step, since people stop just after the thing they want to keep
export function clipAt(timeline: Timeline, step: number): Stretch {
  const { startStep, endStep } = timeline
  const steps = clipMs / stepMsOf(timeline)
  const toStep = Math.min(endStep, Math.max(Math.round(step), startStep + steps))

  return { fromStep: Math.max(startStep, toStep - steps), toStep }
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

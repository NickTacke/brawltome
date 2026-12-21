import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'

export type Knockout = { step: number; slot: number }

// how far before a KO the next and previous keys land, so the hit that caused it plays first
const leadInMs = 2000

// knockoutsOf lists every KO in the match in order: each step a player in play is knocked out. the game also passes
// through ko while it spawns everyone at the start, which is no KO
export function knockoutsOf(timeline: Timeline, slots: number[]): Knockout[] {
  const knockouts: Knockout[] = []

  for (const slot of slots) {
    let previous: string | undefined

    for (const [step, status] of timeline.state[String(slot)]?.status ?? []) {
      if (status === 'ko' && (previous === 'live' || previous === 'held')) {
        knockouts.push({ step, slot })
      }

      previous = status
    }
  }

  return knockouts.sort((left, right) => left.step - right.step)
}

function leadInSteps(timeline: Timeline): number {
  return Math.round(leadInMs / stepMsOf(timeline))
}

// the step to jump to for the next KO after the shown step, or undefined when none is left
export function nextKnockoutStep(timeline: Timeline, knockouts: Knockout[], step: number): number | undefined {
  const leadIn = leadInSteps(timeline)
  const next = knockouts.find((knockout) => knockout.step - leadIn > step + 0.5)

  return next === undefined ? undefined : Math.max(timeline.startStep, next.step - leadIn)
}

// the step to jump to for the KO before the shown step; from just after a KO's lead-in it goes to the one before
export function previousKnockoutStep(timeline: Timeline, knockouts: Knockout[], step: number): number | undefined {
  const leadIn = leadInSteps(timeline)
  const previous = [...knockouts].reverse().find((knockout) => knockout.step - leadIn < step - 0.5)

  return previous === undefined ? undefined : Math.max(timeline.startStep, previous.step - leadIn)
}

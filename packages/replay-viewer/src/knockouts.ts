import type { Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'

export type Knockout = { step: number; slot: number }

// how far before a KO the next and previous keys land, so the hit that caused it plays first
const leadInMs = 2000

// within this much after a KO's lead-in, previous counts the KO as the one being watched and goes to the one before
const watchingMs = 1000

const knockedOut = new Set(['ko', 'eliminated'])

// knockoutsOf lists every KO in the match in order: each step a player in play is knocked out. a last stock goes
// straight to eliminated, and the game passes through ko while it spawns everyone at the start, which is no KO
export function knockoutsOf(timeline: Timeline, slots: number[]): Knockout[] {
  const knockouts: Knockout[] = []

  for (const slot of slots) {
    let previous: string | undefined

    for (const [step, status] of timeline.state[String(slot)]?.status ?? []) {
      if (knockedOut.has(status) && (previous === 'live' || previous === 'held')) {
        knockouts.push({ step, slot })
      }

      previous = status
    }
  }

  return knockouts.sort((left, right) => left.step - right.step)
}

function stepsIn(timeline: Timeline, durationMs: number): number {
  return Math.round(durationMs / stepMsOf(timeline))
}

function landingOf(timeline: Timeline, knockout: Knockout): number {
  return Math.max(timeline.startStep, knockout.step - stepsIn(timeline, leadInMs))
}

// the step to jump to for the next KO after the shown step, or undefined when none is left
export function nextKnockoutStep(timeline: Timeline, knockouts: Knockout[], step: number): number | undefined {
  const next = knockouts.find((knockout) => landingOf(timeline, knockout) > step + 0.5)

  return next === undefined ? undefined : landingOf(timeline, next)
}

// the step to jump to for the KO before the one being watched: just after landing on a KO, the one before it, so
// pressing it while playing keeps going back
export function previousKnockoutStep(timeline: Timeline, knockouts: Knockout[], step: number): number | undefined {
  const landings = [...new Set(knockouts.map((knockout) => landingOf(timeline, knockout)))]
  // landings run in match order, so the ones reached so far come first
  const watchedIndex = landings.filter((landing) => landing <= step + 0.5).length - 1
  const watched = landings[watchedIndex]

  if (watched === undefined) {
    return undefined
  }

  const hasJustLanded = step - watched <= stepsIn(timeline, watchingMs)

  return hasJustLanded ? landings[watchedIndex - 1] : watched
}

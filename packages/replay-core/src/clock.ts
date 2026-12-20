// a timeline counts steps, a page counts milliseconds. no Node APIs
import type { Timeline } from './timeline.ts'

const defaultStepMs = 16

export const stepMsOf = (timeline: Pick<Timeline, 'stepMs'>) => timeline.stepMs ?? defaultStepMs

// the match's length, from its first step to its last
export const durationMsOf = (timeline: Pick<Timeline, 'stepMs' | 'startStep' | 'endStep'>) =>
  (timeline.endStep - timeline.startStep) * stepMsOf(timeline)

// stepAt is the step a time from the match's first step shows; fractional between steps
export const stepAt = (timeline: Pick<Timeline, 'stepMs' | 'startStep'>, timeMs: number) =>
  timeline.startStep + timeMs / stepMsOf(timeline)

// timeAt is the time from the match's first step at a step
export const timeAt = (timeline: Pick<Timeline, 'stepMs' | 'startStep'>, step: number) =>
  (step - timeline.startStep) * stepMsOf(timeline)

// clampStep keeps a step inside the match
export const clampStep = (timeline: Pick<Timeline, 'startStep' | 'endStep'>, step: number) =>
  Math.min(Math.max(step, timeline.startStep), timeline.endStep)

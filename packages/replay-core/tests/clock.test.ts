import { expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { clampStep, durationMsOf, stepAt, timeAt } from '../src/index.ts'

const timeline: Timeline = {
  stepMs: 16,
  startStep: 100,
  endStep: 200,
  animations: [],
  positions: { every: 1 },
  state: {},
}

test('the clock counts from the first step', () => {
  expect(durationMsOf(timeline)).toBe(1600)
  expect(stepAt(timeline, 40)).toBe(102.5)
  expect(timeAt(timeline, 102.5)).toBe(40)
  expect(clampStep(timeline, 50)).toBe(100)
  expect(clampStep(timeline, 250)).toBe(200)
})

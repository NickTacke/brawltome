import { expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { clampStep, durationMsOf, hitboxesAt, hurtboxesAt, launchesAt, stepAt, timeAt } from '../src/index.ts'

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

test('the planned readers give nothing for a timeline without the fields', () => {
  expect(hitboxesAt(timeline, 150)).toEqual([])
  expect(hurtboxesAt(timeline, 150)).toEqual([])
  expect(launchesAt(timeline, 150)).toEqual([])
})

test("hitboxesAt finds every player's shapes at the step", () => {
  const circle = { shape: 'circle' as const, x: 0, y: 0, radius: 10 }

  const hitboxes = [
    { step: 149, slot: 1, shapes: [circle] },
    { step: 150, slot: 1, shapes: [circle] },
    { step: 150, slot: 2, shapes: [circle] },
    { step: 151, slot: 1, shapes: [circle] },
  ]

  expect(hitboxesAt({ ...timeline, hitboxes }, 150.5).map((frame) => [frame.step, frame.slot])).toEqual([
    [150, 1],
    [150, 2],
  ])
})

test('launchesAt lists a launch through its stun', () => {
  const launch = {
    step: 150,
    attacker: 1,
    target: 2,
    x: 0,
    y: 0,
    angle: 45,
    angleAfterDi: 30,
    knockback: 9,
    stunSteps: 20,
  }

  const launches = [launch]

  expect(launchesAt({ ...timeline, launches }, 149)).toEqual([])
  expect(launchesAt({ ...timeline, launches }, 160)).toEqual([{ launch, progress: 0.5 }])
  expect(launchesAt({ ...timeline, launches }, 171)).toEqual([])
})

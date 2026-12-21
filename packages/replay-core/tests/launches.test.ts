import { describe, expect, test } from 'bun:test'
import type { ReplayLaunch } from '../src/index.ts'
import { launchDirection, launchesAt } from '../src/index.ts'

function launchOf(step: number, victim: number, stunMs: number): ReplayLaunch {
  return {
    step,
    attacker: victim === 1 ? 2 : 1,
    victim,
    move: 'SwordNLight',
    strength: 20,
    angle: 45,
    stunMs,
    di: '',
    angleBeforeDi: null,
  }
}

describe('launchesAt', () => {
  const first = launchOf(100, 1, 320)
  const other = launchOf(105, 2, 160)
  const timeline = { stepMs: 16, launches: [first, other] }

  test('lists a launch through its stun, 16 ms a step, with how far through it is', () => {
    expect(launchesAt(timeline, 99)).toEqual([])
    expect(launchesAt(timeline, 100)).toEqual([{ launch: first, progress: 0 }])

    expect(launchesAt(timeline, 110)).toEqual([
      { launch: first, progress: 0.5 },
      { launch: other, progress: 0.5 },
    ])

    expect(launchesAt(timeline, 120)).toEqual([{ launch: first, progress: 1 }])
    expect(launchesAt(timeline, 120.5)).toEqual([])
  })

  test("a new hit on the same player starts the stun over and ends the last one's", () => {
    const again = launchOf(110, 1, 160)
    const rehit = { stepMs: 16, launches: [first, again] }

    expect(launchesAt(rehit, 109)).toEqual([{ launch: first, progress: 0.45 }])
    expect(launchesAt(rehit, 115)).toEqual([{ launch: again, progress: 0.5 }])
    expect(launchesAt(rehit, 121)).toEqual([])
  })

  test('finds none without launches', () => {
    expect(launchesAt({}, 100)).toEqual([])
  })
})

describe('launchDirection', () => {
  test('0 is right and 90 is up, which is negative y in the level', () => {
    const right = launchDirection(0)
    const up = launchDirection(90)
    const downLeft = launchDirection(-135)

    expect(right.x).toBeCloseTo(1)
    expect(right.y).toBeCloseTo(0)
    expect(up.x).toBeCloseTo(0)
    expect(up.y).toBeCloseTo(-1)
    expect(downLeft.x).toBeCloseTo(-Math.SQRT1_2)
    expect(downLeft.y).toBeCloseTo(Math.SQRT1_2)
  })
})

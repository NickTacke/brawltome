import { describe, expect, test } from 'bun:test'
import type { Rect, Sidekick, SidekickPose, Timeline } from '../src/index.ts'
import { sidekickTrack } from '../src/index.ts'

const bounds: Rect = { x: -1000, y: -500, width: 2000, height: 1000 }
const area: Rect = { x: -400, y: -300, width: 800, height: 200 }

// it lets go of its player at 100, waits, comes for them from 700 and is there at 750. as in a replay, its place is
// recorded up to the step before it lets go
const sidekick: Sidekick = {
  slot: 1,
  file: 'Animation_Robot.swf',
  class: 'a__AnimationRobot',
  look: 0,
  tint: [0, 0x64c832, 0.5],
  area,
  states: [
    [0, 'carrying'],
    [100, 'waiting'],
    [700, 'coming'],
    [750, 'carrying'],
  ],
  animation: [
    [0, 0, 0, 0],
    [100, 1, 0, 0.5],
  ],
  transform: [
    [0, 1, 0, 0, 1, -690, -445],
    [99, 1, 0, 0, 1, 300, 50],
    [750, -1, 0, 0, 1, 1200, 0],
  ],
}

function timelineOf(sidekicks: Sidekick[] | undefined, endStep = 800): Timeline {
  return {
    startStep: 0,
    endStep,
    animations: [],
    stage: { cameraBounds: bounds, platforms: [] },
    positions: { every: 4, '1': { from: 0, x: [1200], y: [0] } },
    state: { '1': { animation: [], facingRight: [[0, true]] } },
    sidekicks,
  }
}

const trackOf = (changes: Partial<Sidekick> = {}, view = bounds) =>
  sidekickTrack(timelineOf([{ ...sidekick, ...changes }]), () => view)

const placeOf = (pose: SidekickPose | undefined) => ({
  x: pose?.matrix[4] ?? Number.NaN,
  y: pose?.matrix[5] ?? Number.NaN,
})

describe('sidekickTrack', () => {
  test('carries and lets go where the match has it, under the players and in its own colours', () => {
    const [pose] = trackOf().at(99, bounds)

    expect(pose).toEqual({
      slot: 1,
      state: 'carrying',
      stepsInState: 99,
      animationIndex: 0,
      frame: 0,
      look: '0',
      matrix: [1, 0, 0, 1, 300, 50],
      tint: undefined,
      layer: 'underPlayers',
    })
  })

  test('passes over the players', () => {
    const [pose] = trackOf({ states: [[0, 'passing']] }).at(10, bounds)

    expect(pose?.layer).toBe('overPlayers')
  })

  test('drops its player under them too', () => {
    const [pose] = trackOf({ states: [[0, 'dropping']] }).at(10, bounds)

    expect(pose?.layer).toBe('underPlayers')
  })

  test('flies on from where it let go, and shrinks and takes on the colour of the level as it does', () => {
    const track = trackOf()
    const [first] = track.at(100, bounds)
    const [later] = track.at(300, bounds)

    expect(Math.hypot(placeOf(first).x - 300, placeOf(first).y - 50)).toBeLessThanOrEqual(0.75)
    expect(first).toMatchObject({ state: 'waiting', layer: 'behindLevel', animationIndex: 1 })
    expect(first?.matrix[3]).toBeCloseTo(0.995)
    expect(first?.tint?.multiply[0]).toBeCloseTo(0.995)

    expect(later?.matrix[3]).toBeCloseTo(0.5)
    expect(later?.tint).toEqual({ multiply: [0.5, 0.5, 0.5], add: [50, 100, 25] })
  })

  test('never leaves its area once it is in it, and does not jump', () => {
    const track = trackOf({ states: [[0, 'waiting']] })
    let last = placeOf(track.at(0, bounds)[0])

    for (let step = 1; step <= 800; step++) {
      const place = placeOf(track.at(step, bounds)[0])

      expect(place.x).toBeWithin(area.x, area.x + area.width + 1)
      expect(place.y).toBeWithin(area.y, area.y + area.height + 1)
      expect(Math.hypot(place.x - last.x, place.y - last.y)).toBeLessThan(100)

      last = place
    }
  })

  test('comes for its player, slowly first', () => {
    const track = trackOf()
    const start = placeOf(track.at(700, bounds)[0])
    const halfway = placeOf(track.at(725, bounds)[0])
    const last = placeOf(track.at(749, bounds)[0])

    expect(halfway.x - start.x).toBeCloseTo((1200 - start.x) / 4)
    expect(last.x).toBeWithin(1100, 1200)
    expect(track.at(725, bounds)[0]).toMatchObject({ state: 'coming', layer: 'behindLevel' })
  })

  test('comes for where its player was when it set off', () => {
    const timeline = timelineOf([sidekick])

    // they are at 1200 up to step 700, and on at 600 from 704
    timeline.positions['1'] = {
      from: 0,
      x: Array.from({ length: 177 }, (_, sample) => (sample < 176 ? 1200 : 600)),
      y: Array.from({ length: 177 }, () => 0),
    }

    const track = sidekickTrack(timeline, () => bounds)
    const start = placeOf(track.at(700, bounds)[0])

    expect(placeOf(track.at(725, bounds)[0]).x - start.x).toBeCloseTo((1200 - start.x) / 4)
  })

  // the player it flew in for was knocked out again on the way
  test('comes back from where it flew across, at its full size and in its own colours', () => {
    const track = trackOf({
      states: [
        [0, 'waiting'],
        [100, 'passing'],
        [200, 'coming'],
        [295, 'carrying'],
      ],
      transform: [
        [100, 1, 0, 0, 1, 900, -300],
        [199, 1, 0, 0, 1, -585, -300],
        [295, 1, 0, 0, 1, 1200, 0],
      ],
    })

    const [passing] = track.at(199, bounds)
    const [coming] = track.at(200, bounds)

    expect(placeOf(passing)).toEqual({ x: -585, y: -300 })
    expect(track.at(199.5, bounds)[0]?.matrix).toEqual(passing?.matrix)
    expect(placeOf(coming).x).toBeCloseTo(-585)
    expect(placeOf(coming).y).toBeCloseTo(-300)
    expect(coming?.matrix[3]).toBeCloseTo(1)
    expect(coming?.tint).toEqual({ multiply: [1, 1, 1], add: [0, 0, 0] })
  })

  // the game does too: only one that starts to wait is moved to where it was drawn
  test('jumps nearer to the middle of a close view when it comes back from flying across', () => {
    const close: Rect = { x: -100, y: -200, width: 1000, height: 500 }

    const track = trackOf(
      {
        states: [
          [0, 'passing'],
          [200, 'coming'],
        ],
        transform: [
          [0, 1, 0, 0, 1, 900, -150],
          [199, 1, 0, 0, 1, 0, -150],
        ],
      },
      close,
    )

    // 0.875 of the way out from the middle of the view, 400 and 50
    expect(placeOf(track.at(200, close)[0])).toEqual({ x: 400 - 400 * 0.875, y: 50 - 200 * 0.875 })
  })

  test.each([
    ['the match ends', []],
    ['its player leaves', [[801, 'gone']]],
  ] as Array<[string, Sidekick['states']]>)('is only part of the way there when %s first', (_, after) => {
    const track = trackOf({ states: [[0, 'waiting'], [754, 'coming'], ...after] })
    const start = placeOf(track.at(754, bounds)[0])
    const last = placeOf(track.at(800, bounds)[0])

    // 46 steps of 16 ms into the second and a half it takes
    expect(last.x - start.x).toBeCloseTo((1200 - start.x) * ((46 * 16) / 1500) ** 2, 1)
  })

  test('starts with the match when it is recorded from before it', () => {
    const states: Sidekick['states'] = [
      [-1, 'waiting'],
      [100, 'carrying'],
    ]

    expect(trackOf({ states }).at(0, bounds)[0]).toMatchObject({ state: 'waiting', layer: 'behindLevel' })
  })

  test('looks the way it goes', () => {
    const goingLeft = sidekickTrack(
      { ...timelineOf([sidekick]), positions: { every: 4, '1': { from: 0, x: [-1200], y: [0] } } },
      () => bounds,
    )

    expect(trackOf().at(725, bounds)[0]?.matrix[0]).toBeGreaterThan(0)
    expect(goingLeft.at(725, bounds)[0]?.matrix[0]).toBeLessThan(0)
  })

  test('is drawn nearer to the middle of the view, and smaller, the closer the camera is', () => {
    const close: Rect = { x: -100, y: -200, width: 1000, height: 500 }
    const track = trackOf()
    const whole = track.at(400, bounds)[0]
    const near = track.at(400, close)[0]

    // half the bounds are in view, so 0.875 of the way out from its middle, 400 and 50
    expect(placeOf(near).x).toBeCloseTo(400 + (placeOf(whole).x - 400) * 0.875)
    expect(placeOf(near).y).toBeCloseTo(50 + (placeOf(whole).y - 50) * 0.875)
    expect(near?.matrix[3]).toBeCloseTo(0.5 * 0.875)
  })

  test('lets go without a jump in a close view too', () => {
    const close: Rect = { x: -100, y: -200, width: 1000, height: 500 }
    const [first] = trackOf({}, close).at(100, close)

    expect(Math.hypot(placeOf(first).x - 300, placeOf(first).y - 50)).toBeLessThanOrEqual(0.75)
  })

  test('flies on from where it dropped its player, at its full size and in its own colours', () => {
    const close: Rect = { x: -100, y: -200, width: 1000, height: 500 }

    const states: Sidekick['states'] = [
      [0, 'carrying'],
      [90, 'dropping'],
      [100, 'waiting'],
    ]

    const [first] = trackOf({ states }, close).at(100, close)
    const [letGo] = trackOf({}, close).at(100, close)

    expect(Math.hypot(placeOf(first).x - 300, placeOf(first).y - 50)).toBeLessThanOrEqual(0.75)
    expect(first?.matrix).toEqual(letGo?.matrix ?? [])
    expect(first?.tint).toEqual(letGo?.tint)
  })

  test('stays where it let go of its player, however far away it next lifts them', () => {
    const states: Sidekick['states'] = [
      [0, 'carrying'],
      [90, 'dropping'],
      [134, 'waiting'],
      [700, 'coming'],
      [750, 'carrying'],
    ]

    const track = trackOf({ states })

    expect(placeOf(track.at(120, bounds)[0])).toEqual({ x: 300, y: 50 })
    expect(placeOf(track.at(133.5, bounds)[0])).toEqual({ x: 300, y: 50 })

    const waiting = placeOf(track.at(134, bounds)[0])

    expect(Math.hypot(waiting.x - 300, waiting.y - 50)).toBeLessThanOrEqual(0.75)
  })

  test('is as small as the side of the bounds that is less in view makes it', () => {
    const wide: Rect = { ...bounds, height: 500 }
    const tall: Rect = { ...bounds, width: 1000 }

    expect(trackOf().at(400, wide)[0]?.matrix[3]).toBeCloseTo(0.5 * 0.875)
    expect(trackOf().at(400, tall)[0]?.matrix[3]).toBeCloseTo(0.5 * 0.875)
  })

  // what it was on its way to before is behind it for some of the players
  test.each([
    ['let go', 'carrying'],
    ['came back into view', 'hidden'],
  ] as const)('flies on the way it faces once it %s', (_, before) => {
    for (const slot of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const timeline = timelineOf([
        {
          ...sidekick,
          slot,
          states: [
            [0, 'waiting'],
            [40, before],
            [60, 'waiting'],
          ],
          transform: [[40, 1, 0, 0, 1, 0, -200]],
        },
      ])

      // out of sight, one looks the other way than its player
      timeline.state[String(slot)] = { animation: [], facingRight: [[0, false]] }

      const track = sidekickTrack(timeline, () => bounds)

      expect(placeOf(track.at(60, bounds)[0]).x).toBeGreaterThan(0)
    }
  })

  test('goes on to shrink and to take on the colour of the level out of sight', () => {
    const [back] = trackOf({
      states: [
        [0, 'carrying'],
        [100, 'hidden'],
        [150, 'waiting'],
      ],
    }).at(150, bounds)

    // 50 steps out of sight and one in it
    expect(back?.matrix[3]).toBeCloseTo(1 - 51 * 0.005)
    expect(back?.tint?.multiply[0]).toBeCloseTo(1 - 0.5 * 0.51)
  })

  test('comes back from over the view when it was out of sight', () => {
    const states: Sidekick['states'] = [
      [0, 'hidden'],
      [100, 'waiting'],
    ]

    const track = trackOf({ states })

    expect(track.at(99, bounds)).toEqual([])
    // it comes in by 10 a step from 50 over the view
    expect(placeOf(track.at(100, bounds)[0]).y).toBeWithin(-550, -539)
  })

  test('comes into view looking the other way than its player', () => {
    const states: Sidekick['states'] = [
      [0, 'hidden'],
      [100, 'waiting'],
    ]

    const sideOf = (isFacingRight: boolean) => {
      const timeline = timelineOf([{ ...sidekick, states }])

      timeline.state['1'].facingRight = [[0, isFacingRight]]

      return Math.sign(sidekickTrack(timeline, () => bounds).at(100, bounds)[0]?.matrix[0] ?? 0)
    }

    expect(sideOf(true)).toBe(-1)
    expect(sideOf(false)).toBe(1)
  })

  test('stays where it is just before it lifts its player', () => {
    const track = trackOf()

    expect(track.at(749.5, bounds)[0]?.matrix).toEqual(track.at(749, bounds)[0]?.matrix)
  })

  test('is not there once its player is out', () => {
    expect(trackOf({ states: [[0, 'gone']] }).at(10, bounds)).toEqual([])
  })

  test('shows a step the same each time, whichever came before', () => {
    const forwards = trackOf()
    const backwards = trackOf()
    const later = backwards.at(650, bounds)

    forwards.at(120, bounds)

    expect(forwards.at(650, bounds)).toEqual(later)
    expect(forwards.at(120.5, bounds)).toEqual(backwards.at(120.5, bounds))
  })

  test('is between two places between two steps', () => {
    const track = trackOf()
    const [before] = track.at(740, bounds)
    const [between] = track.at(740.5, bounds)
    const [after] = track.at(741, bounds)

    expect(placeOf(between).x).toBeCloseTo((placeOf(before).x + placeOf(after).x) / 2)
  })

  test('flies its own way for each player', () => {
    const waiting: Sidekick = { ...sidekick, states: [[0, 'waiting']] }
    const [one, two] = sidekickTrack(timelineOf([waiting, { ...waiting, slot: 2 }]), () => bounds).at(0, bounds)

    expect(placeOf(one)).not.toEqual(placeOf(two))
  })

  test('has none for a match without them', () => {
    expect(sidekickTrack(timelineOf(undefined), () => bounds).at(100, bounds)).toEqual([])
  })

  test('holds the last frame of its animation when the art says how many there are', () => {
    const track = trackOf()

    expect(track.at(150, bounds)[0]?.frame).toBe(25)
    expect(track.at(150, bounds, () => 10)[0]?.frame).toBe(9)
  })
})

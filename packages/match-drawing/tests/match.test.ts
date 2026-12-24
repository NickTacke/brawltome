import { describe, expect, test } from 'bun:test'
import type { ReplayHitboxRun, ReplayStage } from '@brawltome/replay-core'
import { cameraTrack } from '@brawltome/replay-core'
import { hitboxPartsAt } from '../src/hitbox-runs'
import { cameraFor, prepareMatch, runsUntil, wholeStageView, withPlayers } from '../src/match'
import { slotColor } from '../src/slot-colors'
import { viewerTimeline } from './support/fixture'

describe('prepareMatch', () => {
  const match = prepareMatch(viewerTimeline())

  test('names and colours each slot, from the players prop first', () => {
    expect([...match.names]).toEqual([
      [1, 'P1'],
      [2, 'P2'],
    ])

    const named = withPlayers(match, [{ slot: 2, name: 'Bödvar main', color: '#ffffff' }])

    expect(named.names.get(2)).toBe('Bödvar main')
    expect(named.colors.get(2)).toBe('#ffffff')
    expect(named.colors.get(1)).toBe(slotColor(1))
  })

  test('says what the timeline has', () => {
    expect(match.has).toEqual({
      knockouts: false,
      shakes: false,
      sidekicks: false,
      inputs: true,
      hitboxes: false,
      stage: false,
      hurtboxes: false,
      launches: false,
      stun: true,
    })
  })

  test("has the api's hurtboxes and launches", () => {
    const hurtboxes = [{ slot: 1, from: 1, x: [0], y: [0], lineX: [0], lineY: [-400], radius: [250] }]
    const launch = { step: 300, attacker: 2, victim: 1, move: 'SwordNLight', strength: 20, angle: 45, stunMs: 336 }
    const launches = [{ ...launch, di: '', angleBeforeDi: null }]
    const source = viewerTimeline()
    const withoutHitstun = source.state.map((state) => ({ ...state, hitstun: [] }))
    const withBoth = prepareMatch({ ...source, state: withoutHitstun, hurtboxes, launches })

    expect(withBoth.has).toMatchObject({ hurtboxes: true, launches: true, stun: false })
  })

  test('says who fell out alone, which is no KO', () => {
    const hasKnockouts = (killer: number | null) => {
      const events = [{ step: 400, type: 'ko', player: 1, killer }]

      return prepareMatch({ ...viewerTimeline(), events }).has.knockouts
    }

    expect(hasKnockouts(2)).toBe(true)
    expect(hasKnockouts(1)).toBe(false)
    expect(hasKnockouts(null)).toBe(false)
  })

  test('finds each part of a hitbox out at a step', () => {
    const hitboxes: ReplayHitboxRun[] = [
      { player: 1, move: 'BaseNeutral', from: 10, steps: [[[0, 160, 60.5, 45, 33]], [], [[1, 170, 60, 40, 30]]] },
    ]

    const withHitboxes = prepareMatch({ ...viewerTimeline(), hitboxes })

    expect(withHitboxes.has.hitboxes).toBe(true)
    expect(hitboxPartsAt(hitboxes, 10.6)).toEqual([{ slot: 1, x: 160, y: 60.5, radiusX: 45, radiusY: 33 }])
    expect(hitboxPartsAt(hitboxes, 11)).toEqual([])
    expect(hitboxPartsAt(hitboxes, 12)).toEqual([{ slot: 1, x: 170, y: 60, radiusX: 40, radiusY: 30 }])
    expect(hitboxPartsAt(hitboxes, 13)).toEqual([])
    expect(hitboxPartsAt(hitboxes, 9)).toEqual([])
  })

  test("takes the timeline's own camera bounds, and the box around its collision lines as the camera's floor", () => {
    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [[1, 'HardCollision']],
      collisions: [{ type: 1, line: [0, 400, 1000, 400] }],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
    }

    const withStage = prepareMatch({ ...viewerTimeline(), stage })

    expect(withStage.bounds).toEqual({ x: -1000, y: -800, width: 3000, height: 1600 })
    expect(withStage.floor).toEqual({ x: 0, y: 400, width: 1000, height: 0 })
  })

  test('the whole stage camera widens to the blast zones while they are drawn', () => {
    const blastZones = {
      left: -2000,
      top: -1500,
      right: 3000,
      bottom: 1500,
      extra: 100,
      hardLeft: false,
      hardRight: false,
      softTop: false,
    }

    const stage: ReplayStage = {
      step: 0,
      collisionTypes: [[1, 'HardCollision']],
      collisions: [{ type: 1, line: [0, 400, 1000, 400] }],
      respawns: [],
      cameraBounds: [-1000, -800, 3000, 1600],
      blastZones,
    }

    const withStage = prepareMatch({ ...viewerTimeline(), stage })

    expect(wholeStageView(withStage, false)).toEqual(withStage.bounds)
    expect(wholeStageView(withStage, true)).toEqual({ x: -2140, y: -1640, width: 5280, height: 3280 })
  })
})

test('the game camera fits its view to the frame shape', () => {
  const match = prepareMatch(viewerTimeline())
  const wide = cameraFor(match, 1, 21 / 9).at(300)
  const square = cameraFor(match, 1, 1).at(300)

  expect((wide?.width ?? 0) / (wide?.height ?? 1)).toBeCloseTo(21 / 9, 1)
  expect((square?.width ?? 0) / (square?.height ?? 1)).toBeCloseTo(1, 1)
})

test('the game camera keeps the tracks of the four speeds used last', () => {
  const match = prepareMatch(viewerTimeline())
  const atHalf = cameraFor(match, 0.5, 16 / 9)
  const atOne = cameraFor(match, 1, 16 / 9)

  for (const speed of [0.75, 1.25, 1.5]) {
    cameraFor(match, speed, 16 / 9)
  }

  expect(cameraFor(match, 1, 16 / 9)).toBe(atOne)
  expect(cameraFor(match, 0.5, 16 / 9)).not.toBe(atHalf)
})

test('runsUntil keeps the part of a path up to a step', () => {
  const run = [0, 10, 20, 30].map((step) => ({ x: step, y: 0, step }))

  expect(runsUntil([run, [{ x: 40, y: 0, step: 40 }]], 20)).toEqual([run.slice(0, 3)])
  expect(runsUntil([run], 5)).toEqual([])
})

test('the game camera plays at the playback speed, built once per speed', () => {
  const match = prepareMatch(viewerTimeline())
  const atDouble = cameraFor(match, 2, 16 / 9)

  expect(cameraFor(match, 2, 16 / 9)).toBe(atDouble)
  expect(cameraFor(match, 1, 16 / 9)).not.toBe(atDouble)

  const expected = cameraTrack(match.timeline, match.bounds, {
    fps: 60,
    speed: 2,
    screen: { width: 1920, height: 1080 },
  })

  for (const step of [0, 100, 300, 500]) {
    expect(atDouble.at(step)).toEqual(expected.at(step))
  }
})

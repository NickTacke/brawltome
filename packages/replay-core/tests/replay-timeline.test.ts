import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '../src/index.ts'
import {
  cameraBoundsOf,
  cameraTrack,
  drawOrderAt,
  hurtboxesAt,
  launchesAt,
  objectsAt,
  poseAt,
  shakeAt,
  sidekickTrack,
  timelineFromReplay,
} from '../src/index.ts'
import {
  replayCasts,
  replayHitboxes,
  replayHurtboxes,
  replayLaunches,
  replaySidekick,
  replayStage,
  replayTimeline,
} from './replay-timeline-fixture.ts'

describe('timelineFromReplay', () => {
  test("takes the api client's ReplayTimeline as it is", () => {
    const input: ReplayTimelineInput = replayTimeline()

    expect(timelineFromReplay(input).endStep).toBe(100)
  })

  test('keys state and positions by slot and names animations as pairs', () => {
    const timeline = timelineFromReplay(replayTimeline())

    expect(Object.keys(timeline.state)).toEqual(['1', '2'])
    expect(timeline.positions['2']).toEqual({ from: 10, x: new Array(10).fill(900), y: new Array(10).fill(-50) })

    expect(timeline.animations).toEqual([
      ['a__Animation', 'Walk'],
      ['a__Animation', 'Idle'],
    ])

    expect(timeline.objectAnimations).toEqual([['a_DashForward', 'Ready']])
  })

  test('drops what a line leaves out: a null look, an empty alpha or order, a null clock', () => {
    const input = replayTimeline()
    const timeline = timelineFromReplay(input)

    expect(timeline.objects?.[0]).toEqual({
      from: 20,
      to: 40,
      owner: 1,
      file: 'SFX_1.swf',
      class: 'a_DashForward',
      behind: true,
      order: [
        [20, 0],
        [30, 2],
      ],
      animation: [[20, 0, 0, 1]],
      transform: [
        [20, 1, 0, 0, 1, 0, 0],
        [30, 1, 0, 0, 1, 100, 0],
      ],
    })

    const older = { ...input, stepZeroTime: null, objects: [{ ...input.objects[0], order: [] }] }

    expect(timeline.stepZeroTime).toBe(2000)
    expect('stepZeroTime' in timelineFromReplay(older)).toBe(false)
    expect('order' in (timelineFromReplay(older).objects?.[0] ?? {})).toBe(false)
  })

  test('plays back like a line: poses, objects and the camera', () => {
    const timeline = timelineFromReplay(replayTimeline())

    expect(poseAt(timeline, 1, 15)).toMatchObject({ animationIndex: 0, frame: 2, x: 50, y: 0, facingRight: true })
    expect(poseAt(timeline, 1, 65)).toBeUndefined()
    expect(poseAt(timeline, 2, 20)).toMatchObject({ weapon: 'Sword', look: 1, facingRight: false })
    expect(objectsAt(timeline, 25).map((object) => object.matrix[4])).toEqual([50])

    const track = cameraTrack(timeline, { x: -2000, y: -1500, width: 6000, height: 3000 })

    expect(track.at(50)).toBeDefined()
  })

  test("reads the api's order, so drawOrderAt finds it", () => {
    const timeline = timelineFromReplay(replayTimeline())

    const drawnAt = (step: number) =>
      drawOrderAt(timeline, step, objectsAt(timeline, step)).map(({ slot }) => slot ?? 'the object')

    expect(drawnAt(29)).toEqual(['the object', 1, 2])
    expect(drawnAt(30)).toEqual([1, 'the object', 2])
  })

  test('leaves the stage out when the timeline carries none', () => {
    expect('stage' in timelineFromReplay(replayTimeline())).toBe(false)
  })

  test("reads the api's hurtboxes and launches, so hurtboxesAt and launchesAt find them", () => {
    const timeline = timelineFromReplay({
      ...replayTimeline(),
      hurtboxes: replayHurtboxes(),
      launches: replayLaunches(),
    })

    expect(hurtboxesAt(timeline, 20)).toEqual([{ slot: 1, fromX: 50, fromY: -30, toX: 50, toY: -70, radius: 25 }])
    expect(launchesAt(timeline, 31).map(({ launch }) => launch.move)).toEqual(['SwordNLight'])
  })

  test('leaves hurtboxes and launches out when the timeline carries none', () => {
    const timeline = timelineFromReplay({ ...replayTimeline(), hurtboxes: [], launches: null })

    expect('hurtboxes' in timeline || 'launches' in timeline).toBe(false)
  })

  test("reads the api's shakes, so shakeAt finds them", () => {
    const timeline = timelineFromReplay({ ...replayTimeline(), shakes: [[40, 6]] })

    expect(shakeAt(timeline, 40)).toBeDefined()
    expect('shakes' in timelineFromReplay({ ...replayTimeline(), shakes: [] })).toBe(false)
  })

  test("reads the api's sidekicks, so sidekickTrack shows them", () => {
    const timeline = timelineFromReplay({ ...replayTimeline(), sidekicks: [replaySidekick()] })
    const view = { x: 0, y: 0, width: 100, height: 100 }

    expect(timeline.sidekicks?.[0]).toMatchObject({ area: { x: -40, y: -30, width: 80, height: 20 }, look: undefined })
    expect(sidekickTrack(timeline, () => view).at(20, view)).toMatchObject([{ slot: 1, state: 'carrying' }])
    expect('sidekicks' in timelineFromReplay({ ...replayTimeline(), sidekicks: null })).toBe(false)
  })

  test('colours a companion as the level does, and no other object', () => {
    const input = replayTimeline()
    const [object] = input.objects
    const tinted = { ...input, objects: [{ ...object, tint: [0, 0x543544, 0.24] as [number, number, number] }] }

    expect(objectsAt(timelineFromReplay(tinted), 25)[0]?.tint?.add).toEqual([20, 12, 16])
    expect(objectsAt(timelineFromReplay(input), 25)[0]?.tint).toBeUndefined()
  })

  test("leaves the api's hitboxes out of the timeline", () => {
    expect('hitboxes' in timelineFromReplay({ ...replayTimeline(), hitboxes: replayHitboxes() })).toBe(false)
  })

  test("takes the api's casts and leaves them out of the timeline", () => {
    const input: ReplayTimelineInput = { ...replayTimeline(), casts: replayCasts() }

    expect('casts' in timelineFromReplay(input)).toBe(false)
  })

  test("reads the api's stage, so the camera stays inside the level's own bounds", () => {
    const timeline = timelineFromReplay({ ...replayTimeline(), stage: replayStage() })

    expect(cameraBoundsOf(timeline)).toEqual({ x: -1280, y: -546.35, width: 4800, height: 2700 })

    expect(timeline.stage?.blastZones).toEqual({
      x: -2000,
      y: -1046.35,
      width: 6240,
      height: 3700,
      extra: 200,
      hardLeft: true,
      hardRight: false,
      softTop: true,
    })

    expect(timeline.stage?.platforms?.map((platform) => platform.isSoft)).toEqual([false, true])
  })
})

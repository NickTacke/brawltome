import { expect, test } from 'bun:test'
import { CAMERA } from '../src/camera.ts'
import { cameraBoundsOf, pathBetween, timelineFromReplay } from '../src/index.ts'
import { replayTimeline } from './replay-timeline-fixture.ts'

const timeline = timelineFromReplay(replayTimeline())

test('pathBetween runs through every sample between the ends, interpolating the ends', () => {
  expect(pathBetween(timeline, 1, 15, 35)).toEqual([
    [
      { x: 50, y: 0, step: 15 },
      { x: 100, y: 0, step: 20 },
      { x: 200, y: 0, step: 30 },
      { x: 250, y: 0, step: 35 },
    ],
  ])
})

test('pathBetween cuts the path while the player is out of play', () => {
  const runs = pathBetween(timeline, 1, 40, 100)

  expect(runs.map((run) => run.map((point) => point.step))).toEqual([
    [40, 50],
    [80, 90, 100],
  ])
})

test('pathBetween is empty for no track or no time', () => {
  expect(pathBetween(timeline, 3, 10, 50)).toEqual([])
  expect(pathBetween(timeline, 1, 50, 50)).toEqual([])
})

test("cameraBoundsOf frames where the players went in play, with the camera's room, never the KO flight", () => {
  const bounds = cameraBoundsOf(timeline)

  // 0 to 900 with 480 either side is under the least width, so it grows about its middle
  expect(bounds).toEqual({
    x: 450 - CAMERA.minWidth / 2,
    y: bounds.y,
    width: CAMERA.minWidth,
    height: CAMERA.minHeight,
  })

  expect(bounds.y + bounds.height / 2).toBe((-50 + 0) / 2 + CAMERA.aimY)
})

test("cameraBoundsOf takes the level's bounds when the timeline has them", () => {
  const cameraBounds = { x: 1, y: 2, width: 3, height: 4 }

  expect(cameraBoundsOf({ ...timeline, stage: { cameraBounds } })).toBe(cameraBounds)
})

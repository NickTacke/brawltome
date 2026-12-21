import { describe, expect, test } from 'bun:test'
import { collisionBoundsOf, segmentAt, stageFromReplay } from '../src/index.ts'
import { replayStage } from './replay-timeline-fixture.ts'

describe('the stage', () => {
  const stage = stageFromReplay(replayStage())
  const [floor, platform] = stage.platforms ?? []

  test('keeps when a line comes and goes, and how it moves', () => {
    expect(platform).toMatchObject({ isSoft: true, kind: 'SoftCollision', fromStep: 50, toStep: 90 })
    expect(floor).toEqual({ fromX: 0, fromY: 400, toX: 1000, toY: 400.5, isSoft: false, kind: 'HardCollision' })
  })

  test('every soft kind the game has is soft', () => {
    const kinds: Array<[number, string]> = [
      [2, 'SoftCollision'],
      [65, 'BouncyHardCollision'],
      [66, 'BouncySoftCollision'],
      [258, 'SoftPressurePlateCollision'],
    ]

    const collisions = kinds.map(([type]) => ({ type, line: [0, 0, 1, 0] as [number, number, number, number] }))
    const read = stageFromReplay({ ...replayStage(), collisionTypes: kinds, collisions })

    expect(read.platforms?.map((line) => line.isSoft)).toEqual([true, false, true, true])
  })

  test('a line is where its keys put it, straight between them and held at the last', () => {
    expect(segmentAt(platform, 49)).toBeUndefined()
    expect(segmentAt(platform, 50)).toEqual({ fromX: 5, fromY: 6, toX: 7, toY: 8 })
    expect(segmentAt(platform, 69.5)?.fromX).toBeCloseTo(10.25)
    expect(segmentAt(platform, 89)).toEqual({ fromX: 15.5, fromY: 6, toX: 17.5, toY: 8 })
    expect(segmentAt(platform, 90)).toBeUndefined()
    expect(segmentAt(floor, 0)).toBe(floor)
  })

  test("the camera's floor is the box around the collision lines", () => {
    expect(collisionBoundsOf(stage)).toEqual({ x: 0, y: 6, width: 1000, height: 394.5 })
    expect(collisionBoundsOf({ cameraBounds: stage.cameraBounds })).toBeUndefined()
  })
})

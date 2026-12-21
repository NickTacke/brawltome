// the level as the replay api's timeline records it (ReplayStage), read into the StageGeometry the camera and a viewer
// take. no Node APIs
import type { Rect } from './geometry.ts'
import type { BlastZones, StageGeometry, StageSegment } from './planned.ts'
import type { ReplayStage } from './replay-timeline.ts'

type Line = { fromX: number; fromY: number; toX: number; toY: number }

// the game names its line types; only SoftCollision is one a player drops through
function softTypesOf(stage: ReplayStage): Set<number> {
  const soft = stage.collisionTypes.filter(([, name]) => name === 'SoftCollision').map(([type]) => type)

  return new Set(soft)
}

function segmentOf(collision: ReplayStage['collisions'][number], softTypes: Set<number>): StageSegment {
  const [fromX, fromY, toX, toY] = collision.line
  const segment: StageSegment = { fromX, fromY, toX, toY, isSoft: softTypes.has(collision.type) }

  if (collision.from !== undefined) {
    segment.fromStep = collision.from
  }

  if (collision.to !== undefined) {
    segment.toStep = collision.to
  }

  if (collision.moves && collision.moves.length > 0) {
    segment.moves = collision.moves
  }

  return segment
}

function blastZonesOf(zones: NonNullable<ReplayStage['blastZones']>): BlastZones {
  const { left, top, right, bottom, extra, hardLeft, hardRight, softTop } = zones

  return { x: left, y: top, width: right - left, height: bottom - top, extra, hardLeft, hardRight, softTop }
}

// stageFromReplay reads the api's stage: its camera bounds, collision lines and blast zones
export function stageFromReplay(stage: ReplayStage): StageGeometry {
  const [x, y, width, height] = stage.cameraBounds
  const softTypes = softTypesOf(stage)

  const geometry: StageGeometry = {
    cameraBounds: { x, y, width, height },
    platforms: stage.collisions.map((collision) => segmentOf(collision, softTypes)),
  }

  if (stage.blastZones) {
    geometry.blastZones = blastZonesOf(stage.blastZones)
  }

  return geometry
}

function keyLine(key: [number, number, number, number, number]): Line {
  return { fromX: key[1], fromY: key[2], toX: key[3], toY: key[4] }
}

function between(from: Line, to: Line, share: number): Line {
  const mix = (start: number, end: number) => start + (end - start) * share

  return {
    fromX: mix(from.fromX, to.fromX),
    fromY: mix(from.fromY, to.fromY),
    toX: mix(from.toX, to.toX),
    toY: mix(from.toY, to.toY),
  }
}

// moves is never empty: stageFromReplay keeps it only when it has keys
function movedLine(moves: NonNullable<StageSegment['moves']>, step: number): Line {
  const nextIndex = moves.findIndex(([keyStep]) => keyStep > step)
  const before = nextIndex === -1 ? moves.at(-1) : moves[nextIndex - 1]
  const after = moves[nextIndex]

  // before the first key or after the last, the line holds there
  if (!before || !after) {
    return keyLine(before ?? after ?? moves[0])
  }

  return between(keyLine(before), keyLine(after), (step - before[0]) / (after[0] - before[0]))
}

// segmentAt is where a collision line is at a step, or undefined while it isn't there
export function segmentAt(segment: StageSegment, step: number): Line | undefined {
  const isGone = step < (segment.fromStep ?? -Infinity) || step >= (segment.toStep ?? Infinity)

  if (isGone) {
    return undefined
  }

  if (!segment.moves) {
    return segment
  }

  return movedLine(segment.moves, step)
}

// collisionBoundsOf is the box around the level's collision lines as they first stand, which the camera takes as its
// floor (CameraOptions.floor)
export function collisionBoundsOf(stage: StageGeometry): Rect | undefined {
  const lines = stage.platforms ?? []

  if (lines.length === 0) {
    return undefined
  }

  const xs = lines.flatMap((line) => [line.fromX, line.toX])
  const ys = lines.flatMap((line) => [line.fromY, line.toY])
  const left = Math.min(...xs)
  const top = Math.min(...ys)

  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}

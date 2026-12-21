// what bh-native will record later and the replay api will then carry: hit and hurt boxes as shapes, and launches.
// none of it is in the timeline yet. these shapes are the plan, so a viewer can be built for them now; they may still
// change before the api ships them, each as a new timeline field. StageGeometry is the level as cameraBoundsOf and a
// viewer read it. the api's own stage (ReplayStage) and hitboxes (ReplayHitboxRun) aren't read into these yet
import type { Rect } from './geometry.ts'

// a collision line of the level, in level units, y down. a soft one is a platform a player can drop through
export type StageSegment = { fromX: number; fromY: number; toX: number; toY: number; isSoft: boolean }

export type StageGeometry = {
  // the rectangle the game's camera stays inside
  cameraBounds: Rect
  // past these a player is knocked out
  blastZones?: Rect
  platforms?: StageSegment[]
}

// one hit or hurt shape, in level units
export type BoxShape =
  | { shape: 'rect'; x: number; y: number; width: number; height: number; rotation?: number }
  | { shape: 'circle'; x: number; y: number; radius: number }
  | { shape: 'capsule'; fromX: number; fromY: number; toX: number; toY: number; radius: number }

// a player's shapes at one step. a list of these is in step order
export type BoxFrame = { step: number; slot: number; shapes: BoxShape[] }

// a hit that sends a player flying
export type Launch = {
  step: number
  attacker: number | null
  target: number
  // where the target was when hit, in level units
  x: number
  y: number
  // the direction they were sent, in degrees clockwise from right (y down), before and after their DI
  angle: number
  angleAfterDi: number
  knockback: number
  // the steps the target can't act for
  stunSteps: number
}

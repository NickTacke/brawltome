// what bh-native will record later and the replay api will then carry: hurt boxes as shapes, and launches. these
// shapes are the plan, so a viewer can be built for them now; they may still change before the api ships them, each
// as a new timeline field. StageGeometry is the level as cameraBoundsOf and a viewer read it, from the api's stage
// (src/stage.ts). the api's hitboxes, hurtboxes and launches (ReplayHitboxRun, ReplayHurtbox, ReplayLaunch) aren't
// read into these yet
import type { Rect } from './geometry.ts'

// a collision line of the level, in level units, y down. a soft one is a platform a player can drop through; kind is
// the game's name for it, such as HardCollision or TriggerCollision, when the level records one. a line that comes
// and goes has the steps it is there between; a moving one has [step, fromX, fromY, toX, toY] keys, straight between
// them and held at the last
export type StageSegment = {
  fromX: number
  fromY: number
  toX: number
  toY: number
  isSoft: boolean
  kind?: string
  fromStep?: number
  toStep?: number
  moves?: Array<[number, number, number, number, number]>
}

// past the rectangle a player in hitstun is knocked out. one not in hitstun has `extra` more past the left and right
// lines unless they are hard, and past the top only when softTop
export type BlastZones = Rect & { extra?: number; hardLeft?: boolean; hardRight?: boolean; softTop?: boolean }

export type StageGeometry = {
  // the rectangle the game's camera stays inside
  cameraBounds: Rect
  blastZones?: BlastZones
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

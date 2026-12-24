import type { LineObject, ReplayPlayerState, Timeline } from '@brawltome/replay-core'

export type GameEvent = {
  step: number
  type: string
  player?: number
  attacker?: number
  target?: number
  move?: string
  damage?: number
}

export type StepState = Omit<ReplayPlayerState, 'slot'>

// one step of the game, as the game writes it. every list holds this step alone, and the animations are numbered by
// the step itself
export type Look = {
  startStep: number
  endStep: number
  stepZeroTime: number
  animations: Array<[string, string]>
  // these are left out of a step with no objects
  objectAnimations?: Array<[string, string]>
  objectLooks?: NonNullable<Timeline['objectLooks']>
  objects?: LineObject[]
  events: GameEvent[]
  state: Record<string, StepState>
  positions: Timeline['positions']
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function isLook(value: unknown): value is Look {
  return (
    isRecord(value) &&
    typeof value.endStep === 'number' &&
    Array.isArray(value.animations) &&
    Array.isArray(value.events) &&
    isRecord(value.state) &&
    isRecord(value.positions)
  )
}

export function readLook(text: string): Look {
  const look: unknown = JSON.parse(text)

  if (!isLook(look)) {
    throw new Error(`the game wrote a step nobody can read: ${text.slice(0, 80)}`)
  }

  return look
}

// the last value of a series, which is the step's own
export function lastOf<Value>(series: Array<[number, Value]> | undefined): Value | undefined {
  return series?.at(-1)?.[1]
}

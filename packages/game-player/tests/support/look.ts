import type { GameEvent, Look, StepState } from '../../src/game/look'

type Player = { hitstun?: boolean; damage?: number; status?: string; animation?: StepState['animation']; x?: number }

type LookParts = {
  step: number
  events?: GameEvent[]
  players?: Record<string, Player>
  animations?: Look['animations']
}

const stateOf = (step: number, { hitstun = false, damage = 0, status = 'live', animation }: Player): StepState => ({
  animation: animation ?? [[step, 0, 0, 1]],
  hitstun: [[step, hitstun]],
  damage: [[step, damage]],
  status: [[step, status]],
})

// one step of the game with two players standing about, but for what a test says
export function lookAt({ step, events = [], players = {}, animations = [['a__Sword', 'Ready']] }: LookParts): Look {
  const both = { '1': {}, '2': {}, ...players }

  return {
    startStep: step,
    endStep: step,
    stepZeroTime: 0,
    animations,
    events,
    state: Object.fromEntries(Object.entries(both).map(([slot, player]) => [slot, stateOf(step, player)])),
    positions: {
      every: 1,
      ...Object.fromEntries(
        Object.entries<Player>(both).map(([slot, { x = 0 }]) => [slot, { from: step, x: [x], y: [0] }]),
      ),
    },
  }
}

export const attack = (step: number, move: string): GameEvent => ({ step, type: 'attack', player: 1, move })

export const hit = (step: number, move: string): GameEvent => ({
  step,
  type: 'hit',
  attacker: 1,
  target: 2,
  move,
  damage: 10,
})

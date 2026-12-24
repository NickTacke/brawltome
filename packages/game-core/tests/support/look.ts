import type { GameEvent, Look } from '../../src/look'

type Player = { hitstun?: boolean; damage?: number; status?: string }

type LookParts = { step: number; events?: GameEvent[]; players?: Record<string, Player> }

const stateOf = (step: number, { hitstun = false, damage = 0, status = 'live' }: Player): Look['state'][string] => ({
  animation: [[step, 0, 0, 1]],
  hitstun: [[step, hitstun]],
  damage: [[step, damage]],
  status: [[step, status]],
  move: [[step, 'SwordAirSide']],
  weapon: [[step, 'Sword']],
})

// one step of the game with two players standing about, but for what a test says
export function lookAt({ step, events = [], players = {} }: LookParts): Look {
  const both = { '1': {}, '2': {}, ...players }

  return {
    startStep: step,
    endStep: step,
    stepZeroTime: 0,
    animations: [['a__Sword', 'Ready']],
    events,
    state: Object.fromEntries(Object.entries(both).map(([slot, player]) => [slot, stateOf(step, player)])),
    positions: { every: 1, '1': { from: step, x: [3], y: [4] }, '2': { from: step, x: [5], y: [6] } },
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

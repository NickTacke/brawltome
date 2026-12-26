// what the judges share. a step is counted from the start of the try
import type { GameEvent, Moment, Slot } from '@brawltome/game-core'
import type { Verdict } from '../combo/attempt'

export type Judge = (moment: Moment, step: number) => Verdict | undefined

export const done = (text: string): Verdict => ({ kind: 'landed', text })
export const missed = (text: string): Verdict => ({ kind: 'dropped', text })

export const framesOf = (count: number) => `${count} ${count === 1 ? 'frame' : 'frames'}`

export const eventOf = ({ events }: Moment, type: string, slot: Slot): GameEvent | undefined =>
  events.find((event) => event.type === type && event.player === slot)

export const hitBy = ({ events }: Moment, slot: Slot): GameEvent | undefined =>
  events.find((event) => event.type === 'hit' && event.attacker === slot)

import type { Opponent } from '@brawltome/game-player'
import { OPPONENTS } from '@brawltome/game-player'

// up, a side and light together is one of these
export const upOptions = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'side', label: 'Side' },
] as const

export const speedOptions = [
  { value: '0.5', label: '0.5x' },
  { value: '0.75', label: '0.75x' },
  { value: '1', label: '1x' },
] as const

export const damageOptions = [
  { value: '0', label: '0%' },
  { value: '50', label: '50%' },
  { value: '100', label: '100%' },
  { value: '150', label: '150%' },
] as const

const opponentLabels: Record<Opponent, string> = {
  stands: 'Stands',
  'dodges out': 'Dodges out',
  'jumps out': 'Jumps out',
  'walks about': 'Walks',
}

export const opponentOptions = OPPONENTS.map((opponent) => ({ value: opponent, label: opponentLabels[opponent] }))

type ValueOf<Options extends ReadonlyArray<{ value: string }>> = Options[number]['value']

export type PlayChoices = { up: ValueOf<typeof upOptions>; speed: ValueOf<typeof speedOptions> }
export type RoomChoices = { opponent: Opponent; damage: ValueOf<typeof damageOptions> }

export const firstPlayChoices: PlayChoices = { up: 'neutral', speed: '1' }
export const firstRoomChoices: RoomChoices = { opponent: 'stands', damage: '0' }

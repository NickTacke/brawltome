// what the page and the game's own thread say to each other
import type { Button, Moment, StringSoFar } from '@brawltome/game-core'
import type { Opponent } from './opponent'

// how a practice starts: the first player's weapon, the second one's damage and what they do
export type Setup = { weapon: string; damage: number; opponent: Opponent }

export type Held = { buttons: Button[]; isNeutralFirst: boolean }

export type Ask =
  | { kind: 'open'; gameUrl: string }
  | { kind: 'setup'; setup: Setup; turn: number }
  | { kind: 'reset'; turn: number }
  // at is when the picture is due, which says how many steps it takes
  | { kind: 'picture'; at: number; held: Held; speed: number; turn: number }

export type Stepped = {
  kind: 'stepped'
  moment: Moment
  strings: StringSoFar[]
  // whose the game was, so what is left over from the player before isn't drawn in the next one
  turn: number
  // the picture it was asked for, or null after a start over, which nobody waited for
  at: number | null
  // how far into the next step that picture was, 0 to 1
  owed: number
}

export type Answer = { kind: 'ready' } | { kind: 'stopped'; error: string } | Stepped

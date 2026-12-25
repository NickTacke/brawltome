// what the page and the game's own thread say to each other
import type { Button, GameEvent, Moment, StringSoFar } from '@brawltome/game-core'
import type { Verdict } from '../combo/attempt'
import type { ExerciseSetup } from '../exercise/exercise'
import type { Opponent } from './opponent'

// how a practice starts: the first player's weapon, the second one's damage and what they do. an exercise has a start and
// an opponent of its own
export type Setup = { weapon: string; damage: number; opponent: Opponent; exercise?: ExerciseSetup }

export type Hold = { buttons: readonly Button[]; isNeutralFirst: boolean }

// tapped is what was pressed since the last picture that was asked for, let go again or not
export type Held = Hold & { tapped: Button[] }

// at is when the picture is due, which says how many steps it takes. every start over is a turn of its own, so what is
// left over from before it isn't taken for a part of it
export type PictureAsk = { kind: 'picture'; at: number; held: Held; speed: number; turn: number }
export type StartAsk = { kind: 'setup'; setup: Setup; turn: number } | { kind: 'reset'; turn: number }
// goes on with another damage or opponent, and gets no answer
export type ChangeAsk = { kind: 'change'; setup: Setup; turn: number }
export type Ask = { kind: 'open'; gameUrl: string } | StartAsk | ChangeAsk | PictureAsk

// buttons that went into the game on a step, with everything that was held on it. the game may do nothing with them
export type Pressed = { step: number; buttons: Button[]; held: readonly Button[] }

export type Stepped = {
  kind: 'stepped'
  moment: Moment
  // of every step it took to get there
  strings: StringSoFar[]
  events: GameEvent[]
  presses: Pressed[]
  // how a try at an exercise went, once on the step it was decided
  verdict?: Verdict
  turn: number
  // the picture it was asked for, or null after a start over
  at: number | null
  // how far into the next step that picture was, 0 to 1
  owed: number
}

export type Answer =
  // whole percents of the game's files
  | { kind: 'loading'; percent: number }
  | { kind: 'ready' }
  | { kind: 'stopped'; error: string }
  // it crashed and starts over by itself, which the next answer is the first moment of
  | { kind: 'crashed'; error: string; turn: number }
  // no step was due at that picture
  | { kind: 'waited'; turn: number }
  | Stepped

import type { Button } from './buttons'
import type { Game, Start } from './game'
import { GameStopped } from './game-stopped'
import type { Moment, Slot } from './moment'

export type Press = {
  buttons: readonly Button[]
  // the steps after the start it is held from and until
  at: number
  until?: number
  slot?: Slot
}

export type Script = { start?: Start; presses: Press[]; steps: number }

// about how long a finger stays on a key
const tapSteps = 3

const slots: Slot[] = [1, 2]

function heldAt(presses: Press[], slot: Slot, step: number): Button[] {
  return presses
    .filter((press) => (press.slot ?? 1) === slot && step >= press.at && step < (press.until ?? press.at + tapSteps))
    .flatMap(({ buttons }) => buttons)
}

// undefined once the match's time is up
function nextIn(game: Game): Moment | undefined {
  try {
    return game.step()
  } catch (error) {
    if (error instanceof GameStopped && error.reason === 'over') {
      return undefined
    }

    throw error
  }
}

// starts over and plays what is written down, a step each time the next moment is asked for, until the steps or the
// match are over
export function* play(game: Game, { start, presses, steps }: Script): Generator<Moment, void> {
  game.reset(start)

  for (let step = 0; step < steps; step++) {
    for (const slot of slots) {
      game.hold(slot, heldAt(presses, slot, step))
    }

    const moment = nextIn(game)

    if (!moment) {
      return
    }

    yield moment

    if (moment.isOver) {
      return
    }
  }
}

// what the game's own thread does with what the page asks, one thing at a time
import type { Game, GameEvent, StringSoFar } from '@brawltome/game-core'
import { GameStopped } from '@brawltome/game-core'
import type { Happened } from '../combo/attempt'
import type { Answer, Ask, ChangeAsk, PictureAsk, StartAsk } from './messages'
import { createPace } from './pace'
import type { Practice } from './practice'
import { createPractice } from './practice'
import { createPresses } from './presses'

type Opened = { game: Game; practice: Practice }

type AnsweringOptions = {
  open: (gameUrl: string) => Promise<Game>
  say: (answer: Answer) => void
}

// the rest of the saved game comes in between steps, a little at a time
const restMs = 3

const nothingYet: Happened = { strings: [], events: [] }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const isMatchOver = (error: unknown) => error instanceof GameStopped && error.reason === 'over'

export function createAnswering({ open, say }: AnsweringOptions): (ask: Ask) => Promise<void> {
  const pace = createPace()
  const presses = createPresses()
  let opened: Promise<Opened> | undefined
  let answered: Promise<void> = Promise.resolve()

  const start = async (gameUrl: string): Promise<Opened> => {
    const game = await open(gameUrl)
    const practice = createPractice(game)

    say({ kind: 'ready' })

    return { game, practice }
  }

  const sayStepped = (practice: Practice, turn: number, at: number | null, happened: Happened) =>
    say({ kind: 'stepped', moment: practice.moment(), ...happened, turn, at, owed: pace.owed() })

  const playPicture = (practice: Practice, { at, held, speed, turn }: PictureAsk) => {
    presses.see(held)

    const steps = pace.due(at, speed)
    const strings: StringSoFar[] = []
    const events: GameEvent[] = []

    if (steps === 0) {
      say({ kind: 'waited', turn })

      return
    }

    for (let done = 0; done < steps; done++) {
      const string = practice.step({ buttons: presses.next(), isNeutralFirst: held.isNeutralFirst })

      events.push(...practice.moment().events)

      if (string) {
        strings.push(string)
      }
    }

    sayStepped(practice, turn, at, { strings, events })
  }

  const startOver = (practice: Practice, ask: StartAsk) => {
    pace.clear()
    presses.clear()

    if (ask.kind === 'setup') {
      practice.begin(ask.setup)
    } else {
      practice.reset()
    }

    sayStepped(practice, ask.turn, null, nothingYet)
  }

  // a game that stops starts over, rather than leave the player with none
  const recover = async ({ game, practice }: Opened, turn: number, error: unknown) => {
    if (!isMatchOver(error)) {
      await game.restart()
      say({ kind: 'crashed', error: messageOf(error), turn })
    }

    presses.clear()
    practice.reset()
    sayStepped(practice, turn, null, nothingYet)
  }

  const answer = async (ask: PictureAsk | StartAsk | ChangeAsk) => {
    if (!opened) {
      return
    }

    const { game, practice } = await opened

    try {
      if (ask.kind === 'picture') {
        playPicture(practice, ask)
      } else if (ask.kind === 'change') {
        practice.change(ask.setup)
      } else {
        startOver(practice, ask)
      }
    } catch (error) {
      await recover({ game, practice }, ask.turn, error)
    }

    game.takeRest(restMs)
  }

  const stop = (error: unknown) => say({ kind: 'stopped', error: messageOf(error) })

  return (ask) => {
    if (ask.kind === 'open') {
      opened = start(ask.gameUrl)
      answered = opened.then(() => undefined, stop)
    } else {
      answered = answered.then(() => answer(ask)).catch(stop)
    }

    return answered
  }
}

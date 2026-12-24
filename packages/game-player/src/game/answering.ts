// what the game's own thread does with what the page asks, one thing at a time
import type { Button, Game, StringSoFar } from '@brawltome/game-core'
import { GameStopped } from '@brawltome/game-core'
import type { Answer, Ask, Held, PictureAsk, StartAsk } from './messages'
import { createPace } from './pace'
import type { Practice } from './practice'
import { createPractice } from './practice'

type Opened = { game: Game; practice: Practice }

type AnsweringOptions = {
  open: (gameUrl: string) => Promise<Game>
  say: (answer: Answer) => void
}

// the rest of the saved game comes in between steps, a little at a time
const restMs = 3

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const isMatchOver = (error: unknown) => error instanceof GameStopped && error.reason === 'over'

// a press shorter than a step still counts for one
function createTaps() {
  const tapped = new Set<Button>()
  let before: Button[] = []

  return {
    see: ({ buttons }: Held) => {
      for (const button of buttons) {
        if (!before.includes(button)) {
          tapped.add(button)
        }
      }

      before = buttons
    },
    addTo: ({ buttons, isNeutralFirst }: Held): Held => {
      const all = [...new Set([...buttons, ...tapped])]

      tapped.clear()

      return { buttons: all, isNeutralFirst }
    },
    clear: () => tapped.clear(),
  }
}

export function createAnswering({ open, say }: AnsweringOptions): (ask: Ask) => Promise<void> {
  const pace = createPace()
  const taps = createTaps()
  let opened: Promise<Opened> | undefined
  let answered: Promise<void> = Promise.resolve()

  const start = async (gameUrl: string): Promise<Opened> => {
    const game = await open(gameUrl)
    const practice = createPractice(game)

    say({ kind: 'ready' })

    return { game, practice }
  }

  const sayStepped = (practice: Practice, turn: number, at: number | null, strings: StringSoFar[]) =>
    say({ kind: 'stepped', moment: practice.moment(), strings, turn, at, owed: pace.owed() })

  const playPicture = (practice: Practice, { at, held, speed, turn }: PictureAsk) => {
    taps.see(held)

    const steps = pace.due(at, speed)
    const strings: StringSoFar[] = []

    if (steps === 0) {
      say({ kind: 'waited', turn })

      return
    }

    for (let done = 0; done < steps; done++) {
      const string = practice.step(taps.addTo(held))

      if (string) {
        strings.push(string)
      }
    }

    sayStepped(practice, turn, at, strings)
  }

  const startOver = (practice: Practice, ask: StartAsk) => {
    pace.clear()
    taps.clear()

    if (ask.kind === 'setup') {
      practice.change(ask.setup)
    } else {
      practice.reset()
    }

    sayStepped(practice, ask.turn, null, [])
  }

  // a game that stops starts over, rather than leave the player with none
  const recover = async ({ game, practice }: Opened, turn: number, error: unknown) => {
    if (!isMatchOver(error)) {
      await game.restart()
      say({ kind: 'crashed', error: messageOf(error), turn })
    }

    practice.reset()
    sayStepped(practice, turn, null, [])
  }

  const answer = async (ask: PictureAsk | StartAsk) => {
    if (!opened) {
      return
    }

    const { game, practice } = await opened

    try {
      if (ask.kind === 'picture') {
        playPicture(practice, ask)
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

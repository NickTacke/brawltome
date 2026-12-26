// what the game's own thread does with what the page asks, one thing at a time
import type { Game, GameEvent, StringSoFar } from '@brawltome/game-core'
import { GameStopped } from '@brawltome/game-core'
import type { Happened, Verdict } from '../combo/attempt'
import type { ExerciseRun } from '../exercise/exercise-run'
import { createExerciseRun } from '../exercise/exercise-run'
import type { Answer, Ask, ChangeAsk, Hold, PictureAsk, Pressed, Setup, StartAsk } from './messages'
import { createPace } from './pace'
import type { Practice } from './practice'
import { createPractice } from './practice'
import { createPresses } from './presses'

type Opened = { game: Game; practice: Practice }

type Stepping = Happened & { verdict?: Verdict }

type AnsweringOptions = {
  open: (gameUrl: string, onLoaded: (percent: number) => void) => Promise<Game>
  say: (answer: Answer) => void
}

// a game that crashes this often, each time soon after the last, would never stop doing so
const mostCrashes = 3
const soonSteps = 625

const nothingYet: Happened = { strings: [], events: [], presses: [] }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const isMatchOver = (error: unknown) => error instanceof GameStopped && error.reason === 'over'

export function createAnswering({ open, say }: AnsweringOptions): (ask: Ask) => Promise<void> {
  const pace = createPace()
  const presses = createPresses()
  let opened: Promise<Opened> | undefined
  // what the page asked for last, to begin again with after a crash
  let wanted: Setup | undefined
  // what is played instead of the practice
  let run: ExerciseRun | undefined
  let answered: Promise<void> = Promise.resolve()
  let crashes = 0
  let stepsSinceCrash = 0

  const start = async (gameUrl: string): Promise<Opened> => {
    const game = await open(gameUrl, (percent) => say({ kind: 'loading', percent }))
    const practice = createPractice(game)

    say({ kind: 'ready' })

    return { game, practice }
  }

  const sayStepped = (practice: Practice, turn: number, at: number | null, happened: Stepping) =>
    say({ kind: 'stepped', moment: (run ?? practice).moment(), ...happened, turn, at, owed: pace.owed() })

  const playStep = (practice: Practice, hold: Hold) => {
    if (!run) {
      return { string: practice.step(hold), moment: practice.moment() }
    }

    run.step(hold)

    return { moment: run.moment(), verdict: run.verdict() }
  }

  const playPicture = (practice: Practice, { at, held, speed, turn }: PictureAsk) => {
    presses.see(held)

    const steps = pace.due(at, speed)
    const strings: StringSoFar[] = []
    const events: GameEvent[] = []
    const pressed: Pressed[] = []
    let verdict: Verdict | undefined

    if (steps === 0) {
      say({ kind: 'waited', turn })

      return
    }

    for (let done = 0; done < steps; done++) {
      const buttons = presses.next()
      const played = playStep(practice, { buttons, isNeutralFirst: held.isNeutralFirst })
      const { string, moment } = played

      stepsSinceCrash++
      verdict ??= played.verdict
      events.push(...moment.events)

      if (presses.down().length > 0) {
        pressed.push({ step: moment.step, buttons: presses.down(), held: buttons })
      }

      if (string) {
        strings.push(string)
      }
    }

    sayStepped(practice, turn, at, { strings, events, presses: pressed, verdict })
  }

  const resetPlayed = (practice: Practice) => {
    const played = run ?? practice

    played.reset()
  }

  const begin = ({ game, practice }: Opened, asked: Setup) => {
    const { exercise, ...setup } = asked

    wanted = asked
    run = exercise && createExerciseRun(game, { ...setup, exercise })

    if (!run) {
      practice.begin(setup)
    }
  }

  const startOver = ({ game, practice }: Opened, ask: StartAsk) => {
    pace.clear()
    presses.clear()

    if (ask.kind === 'setup') {
      begin({ game, practice }, ask.setup)
    } else {
      resetPlayed(practice)
    }

    sayStepped(practice, ask.turn, null, nothingYet)
  }

  const countCrash = () => {
    crashes = stepsSinceCrash > soonSteps ? 1 : crashes + 1
    stepsSinceCrash = 0
  }

  // a game that stops starts over, rather than leave the player with none
  const recover = async ({ game, practice }: Opened, turn: number, error: unknown) => {
    if (!isMatchOver(error)) {
      countCrash()

      if (crashes >= mostCrashes) {
        throw error
      }

      say({ kind: 'crashed', error: messageOf(error), turn })
      await game.restart()
    }

    presses.clear()

    // the crash may have come before what was asked for had begun
    if (wanted) {
      begin({ game, practice }, wanted)
    }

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
        wanted = ask.setup
        practice.change(ask.setup)
      } else {
        startOver({ game, practice }, ask)
      }
    } catch (error) {
      await recover({ game, practice }, ask.turn, error)
    }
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

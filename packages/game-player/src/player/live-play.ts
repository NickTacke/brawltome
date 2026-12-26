// the page's own player in the game: what is held goes in, and what to draw comes out
import type { StringSoFar } from '@brawltome/game-core'
import type { Match } from '@brawltome/match-drawing'
import type { Tried, Verdict } from '../combo/attempt'
import { createAttempt } from '../combo/attempt'
import { createProgress } from '../combo/progress'
import type { Exercise } from '../exercise/exercise'
import { isAnyoneOut } from '../game/is-anyone-out'
import type { Setup, Stepped } from '../game/messages'
import type { Session, SharedGame } from '../game/shared-game'
import type { InputSettings } from '../input/held-buttons'
import { listenToButtons } from '../input/held-buttons'
import type { Moment } from '../picture/between-steps'
import { createBetweenSteps } from '../picture/between-steps'
import type { LookReader } from '../picture/match-of-look'
import { createStartGate } from './start-gate'

// how long a verdict or a knockout stays before it starts over
const verdictMs = 900
// how long nothing pressed takes to start over, at the game's own speed
const idleMs = 2500

export type LivePlayOptions = {
  game: SharedGame
  reader: LookReader
  setup: Setup
  // the moves to land and what to press for them, or none for free play and an exercise
  tried: Tried
  // it has a judge of its own, in the game's thread
  exercise?: Pick<Exercise, 'stillMs'> | undefined
  input: () => InputSettings
  onReady: () => void
  onString: (string: StringSoFar) => void
  // how many of the inputs they did so far
  onDone: (count: number) => void
  onVerdict: (verdict: Verdict | null) => void
  onStartOver: () => void
  // the first moment of a try is in, which is later than the start over: the game plays its way there
  onStarted: () => void
  // the game crashed, and starts over by itself
  onCrashed: (error: Error) => void
  onLeft: () => void
  onFailed: (error: Error) => void
}

export function startLivePlay(options: LivePlayOptions) {
  const { reader, exercise } = options
  const isFreePlay = options.tried.moves.length === 0 && !exercise
  const between = createBetweenSteps(reader.matchFrom)
  const attempt = createAttempt(options.tried)
  const progress = createProgress(options.tried.inputs)
  const buttons = listenToButtons(options.input)
  let last: Match | undefined
  let startOverAt: number | null = null
  let usedAt: number | null = null
  const gate = exercise && createStartGate(exercise.stillMs)

  const onStep = ({ moment, strings, events, presses, at, owed, verdict: decided }: Stepped) => {
    last = reader.matchOf(moment.look, { before: last, hasCrates: isFreePlay })
    between.add(last, { askedAt: at, arrivedAt: performance.now(), owed })

    if (at === null) {
      gate?.arrive(performance.now())
      options.onStarted()
    }

    for (const string of strings) {
      options.onString(string)
    }

    options.onDone(progress.read(events))

    const verdict = decided ?? attempt.read(moment, { strings, events, presses })

    // a try nobody touched is none
    if (verdict && (!exercise || usedAt !== null)) {
      options.onVerdict(verdict)
    }

    // a try is over with a knockout, but free play goes on once they respawn
    if (verdict || (!isFreePlay && isAnyoneOut(moment))) {
      startOverAt ??= performance.now() + verdictMs
    }
  }

  const beginAgain = () => {
    gate?.close(usedAt !== null)
    attempt.clear()
    progress.clear()
    startOverAt = null
    usedAt = null
    options.onStartOver()
  }

  const stop = () => {
    buttons.stop()
    between.clear()
  }

  const session: Session = options.game.take({
    setup: options.setup,
    onReady: () => {
      // what was pressed while it loaded is no part of the game
      buttons.take()
      options.onReady()
    },
    onStep,
    onCrashed: (error) => {
      beginAgain()
      options.onCrashed(error)
    },
    onLeft: () => {
      stop()
      options.onLeft()
    },
    onFailed: (error) => {
      stop()
      options.onFailed(error)
    },
  })

  const startOver = () => {
    session.reset()
    beginAgain()
  }

  const isTimeToStartOver = (nowMs: number, speed: number) => {
    // what went wrong stays for its own time, also when nothing was pressed for longer
    if (startOverAt !== null) {
      return nowMs > startOverAt
    }

    return !isFreePlay && !exercise && usedAt !== null && (nowMs - usedAt) * speed > idleMs
  }

  // what is pressed while the game is busy waits for the next one
  const ask = (nowMs: number, speed: number) => {
    const held = buttons.take()

    if (gate?.pass(nowMs, held) === false) {
      return
    }

    if (held.buttons.length > 0 || held.tapped.length > 0) {
      usedAt = nowMs
    }

    if (isTimeToStartOver(nowMs, speed)) {
      startOver()
    } else {
      session.picture(nowMs, held, speed)
    }
  }

  return {
    startOver,
    change: (setup: Setup) => {
      if (session.change(setup)) {
        beginAgain()
      }
    },
    leave: session.leave,
    // asks the game for the steps due and says what to draw meanwhile: a slow step is one late picture, never a wait
    picture: (nowMs: number, speed: number): Moment | undefined => {
      if (gate?.isThere() !== false && session.isFree()) {
        ask(nowMs, speed)
      }

      return between.at(nowMs, speed)
    },
  }
}

export type LivePlay = ReturnType<typeof startLivePlay>

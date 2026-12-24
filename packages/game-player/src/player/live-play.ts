// the page's own player in the game: what is held goes in, and what to draw comes out
import type { StringSoFar } from '@brawltome/game-core'
import type { Match } from '@brawltome/match-drawing'
import type { Verdict } from '../combo/attempt'
import { createAttempt } from '../combo/attempt'
import type { Setup, Stepped } from '../game/messages'
import type { Session, SharedGame } from '../game/shared-game'
import type { InputSettings } from '../input/held-buttons'
import { listenToButtons } from '../input/held-buttons'
import type { Moment } from '../picture/between-steps'
import { createBetweenSteps } from '../picture/between-steps'
import type { LookReader } from '../picture/match-of-look'

// how long a verdict stays before the combo starts over, and how long nothing pressed takes to
const verdictMs = 900
const idleMs = 2500

export type LivePlayOptions = {
  game: SharedGame
  reader: LookReader
  setup: Setup
  // the moves to land, or none for free play
  moves: string[]
  input: () => InputSettings
  onReady: () => void
  onString: (string: StringSoFar) => void
  onVerdict: (verdict: Verdict | null) => void
  onStartOver: () => void
  onLeft: () => void
  onFailed: (error: Error) => void
}

export function startLivePlay(options: LivePlayOptions) {
  const { reader } = options
  const isFreePlay = options.moves.length === 0
  const between = createBetweenSteps(reader.matchFrom)
  const attempt = createAttempt(options.moves)
  const buttons = listenToButtons(options.input)
  let last: Match | undefined
  let startOverAt: number | null = null
  let usedAt: number | null = null

  const onStep = ({ moment, strings, at, owed }: Stepped) => {
    last = reader.matchOf(moment.look, last)
    between.add(last, { askedAt: at, arrivedAt: performance.now(), owed })

    for (const string of strings) {
      options.onString(string)
    }

    const verdict = attempt.read(moment, strings)

    if (verdict) {
      startOverAt = performance.now() + verdictMs
      options.onVerdict(verdict)
    }
  }

  const stop = () => {
    buttons.stop()
    between.clear()
  }

  const session: Session = options.game.take({
    setup: options.setup,
    onReady: options.onReady,
    onStep,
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
    attempt.clear()
    startOverAt = null
    usedAt = null
    options.onStartOver()
  }

  const isTimeToStartOver = (nowMs: number) => {
    const isIdle = !isFreePlay && usedAt !== null && nowMs - usedAt > idleMs

    return isIdle || (startOverAt !== null && nowMs > startOverAt)
  }

  return {
    startOver,
    change: session.change,
    leave: session.leave,
    // asks the game for the steps due and says what to draw meanwhile: a slow step is one late picture, never a wait
    picture: (nowMs: number, speed: number): Moment | undefined => {
      const held = buttons.take()

      if (held.buttons.length > 0) {
        usedAt = nowMs
      }

      if (isTimeToStartOver(nowMs)) {
        startOver()
      } else {
        session.picture(nowMs, held, speed)
      }

      return between.at(nowMs, speed)
    },
  }
}

export type LivePlay = ReturnType<typeof startLivePlay>

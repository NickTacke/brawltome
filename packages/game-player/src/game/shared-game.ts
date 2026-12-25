// the one game of a page, which any number of players take turns with. a game takes hundreds of megabytes, so it loads
// when the first of them wants it and there is never a second
import type { Answer, Ask, Held, Setup, Stepped } from './messages'
import { startWorker } from './start-worker'

export type Session = {
  // whether the game can be asked for more, so a slow one is late and never runs far behind
  isFree: () => boolean
  // asks for the steps due at this picture, with what is held
  picture: (at: number, held: Held, speed: number) => void
  // whether it starts over for it, as it does for another weapon
  change: (setup: Setup) => boolean
  reset: () => void
  leave: () => void
}

// after a key a browser may hold back messages until its next picture is drawn, the game's answer among them. so the
// press goes along with that picture, answer or not
const mostUnanswered = 2

export type Holder = {
  setup: Setup
  onReady: () => void
  onStep: (stepped: Stepped) => void
  // it starts over by itself
  onCrashed: (error: Error) => void
  // another player took the game, or this one left it
  onLeft: () => void
  onFailed: (error: Error) => void
}

// the address is a whole one, as the game's thread knows no page to add the rest of it from
export function createSharedGame(gameUrl: string, start: () => Worker = startWorker) {
  let worker: Worker | undefined
  let isReady = false
  let unanswered = 0
  let loadedPercent = 0
  let holder: Holder | undefined
  let turn = 0

  const errorOf = (message: string) => new Error(`play the game of ${gameUrl}: ${message}`)

  const ask = (asked: Ask) => {
    unanswered++
    worker?.postMessage(asked)
  }

  // what was asked before it doesn't count any more
  const askAnew = (asked: (turn: number) => Ask) => {
    turn++
    unanswered = 0
    ask(asked(turn))
  }

  const begin = () => {
    if (holder) {
      const { setup } = holder

      askAnew((newTurn) => ({ kind: 'setup', setup, turn: newTurn }))
      holder.onReady()
    }
  }

  // the next player to want the game loads it again
  const close = () => {
    worker?.terminate()
    worker = undefined
    isReady = false
    loadedPercent = 0
    holder = undefined
  }

  const fail = (message: string) => {
    const failed = holder

    close()
    failed?.onFailed(errorOf(message))
  }

  const onPlayed = (played: Exclude<Answer, { kind: 'loading' | 'ready' | 'stopped' }>) => {
    // also when they started over meanwhile, or nobody would hear of it
    if (played.kind === 'crashed') {
      holder?.onCrashed(errorOf(played.error))

      return
    }

    if (played.turn !== turn) {
      return
    }

    unanswered--

    if (played.kind === 'stepped') {
      holder?.onStep(played)
    }
  }

  const onAnswer = ({ data }: MessageEvent<Answer>) => {
    if (data.kind === 'stopped') {
      fail(data.error)
    } else if (data.kind === 'loading') {
      loadedPercent = data.percent
    } else if (data.kind === 'ready') {
      isReady = true
      begin()
    } else {
      onPlayed(data)
    }
  }

  const load = () => {
    if (worker) {
      return
    }

    worker = start()
    worker.addEventListener('message', onAnswer)
    worker.addEventListener('error', (event) => fail(event.message || 'its thread did not start'))
    ask({ kind: 'open', gameUrl })
  }

  const sessionOf = (own: Holder): Session => {
    const isPlaying = () => holder === own && isReady

    return {
      isFree: () => isPlaying() && unanswered < mostUnanswered,
      picture: (at, held, speed) => {
        if (isPlaying()) {
          ask({ kind: 'picture', at, held, speed, turn })
        }
      },
      change: (setup) => {
        const isStart = setup.weapon !== own.setup.weapon

        own.setup = setup

        if (!isPlaying()) {
          return false
        }

        if (isStart) {
          askAnew((newTurn) => ({ kind: 'setup', setup, turn: newTurn }))
        } else {
          worker?.postMessage({ kind: 'change', setup, turn } satisfies Ask)
        }

        return isStart
      },
      reset: () => {
        if (isPlaying()) {
          askAnew((newTurn) => ({ kind: 'reset', turn: newTurn }))
        }
      },
      leave: () => {
        if (holder === own) {
          holder = undefined
          own.onLeft()
        }
      },
    }
  }

  const take = (next: Holder): Session => {
    const before = holder

    holder = next
    before?.onLeft()
    load()

    if (isReady) {
      begin()
    }

    return sessionOf(next)
  }

  return { load, take, close, loadedPercent: () => loadedPercent }
}

export type SharedGame = ReturnType<typeof createSharedGame>

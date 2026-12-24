// the one game of a page, which any number of players take turns with. a game takes hundreds of megabytes, so it loads
// when the first of them wants it and there is never a second
import type { Answer, Ask, Held, Setup, Stepped } from './messages'
import { startWorker } from './start-worker'

export type Session = {
  // asks for the steps due at this picture, with what is held
  picture: (at: number, held: Held, speed: number) => void
  change: (setup: Setup) => void
  reset: () => void
  leave: () => void
}

export type Holder = {
  setup: Setup
  onReady: () => void
  onStep: (stepped: Stepped) => void
  // another player took the game, or this one left it
  onLeft: () => void
  onFailed: (error: Error) => void
}

// the address is a whole one, as the game's thread knows no page to add the rest of it from
export function createSharedGame(gameUrl: string, start: () => Worker = startWorker) {
  let worker: Worker | undefined
  let isReady = false
  let holder: Holder | undefined
  let turn = 0

  const ask = (asked: Ask) => worker?.postMessage(asked)

  const begin = () => {
    if (holder) {
      ask({ kind: 'setup', setup: holder.setup, turn })
      holder.onReady()
    }
  }

  // the next player to want the game tries again
  const fail = (message: string) => {
    const failed = holder

    worker?.terminate()
    worker = undefined
    isReady = false
    holder = undefined
    turn++
    failed?.onFailed(new Error(`play the game of ${gameUrl}: ${message}`))
  }

  const onAnswer = ({ data }: MessageEvent<Answer>) => {
    if (data.kind === 'stopped') {
      fail(data.error)

      return
    }

    if (data.kind === 'ready') {
      isReady = true
      begin()

      return
    }

    if (data.turn === turn) {
      holder?.onStep(data)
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

  const take = (next: Holder): Session => {
    const before = holder

    holder = next
    turn++
    before?.onLeft()

    const own = turn
    const isOwn = () => turn === own

    load()

    if (isReady) {
      begin()
    }

    const askOwn = (asked: Ask) => {
      if (isOwn() && isReady) {
        ask(asked)
      }
    }

    return {
      picture: (at, held, speed) => askOwn({ kind: 'picture', at, held, speed, turn: own }),
      change: (setup) => {
        next.setup = setup
        askOwn({ kind: 'setup', setup, turn: own })
      },
      reset: () => askOwn({ kind: 'reset', turn: own }),
      leave: () => {
        if (isOwn()) {
          holder = undefined
          turn++
          next.onLeft()
        }
      },
    }
  }

  return { load, take }
}

export type SharedGame = ReturnType<typeof createSharedGame>

const sharedGames = new Map<string, SharedGame>()

export function sharedGameAt(gameUrl: string): SharedGame {
  const address = new URL(gameUrl, document.baseURI).href
  const shared = sharedGames.get(address) ?? createSharedGame(address)

  sharedGames.set(address, shared)

  return shared
}

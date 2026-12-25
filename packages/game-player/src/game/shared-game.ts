// the one game of a page, which any number of players take turns with. a game takes hundreds of megabytes, so it loads
// when the first of them wants it and there is never a second
import type { Answer, Ask, Held, Setup, Stepped } from './messages'
import { startWorker } from './start-worker'

export type Session = {
  // whether the game is done with what it was asked, so a slow one is late and never runs behind
  isFree: () => boolean
  // asks for the steps due at this picture, with what is held
  picture: (at: number, held: Held, speed: number) => void
  // whether it starts over for it, as it does for another weapon
  change: (setup: Setup) => boolean
  reset: () => void
  leave: () => void
}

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
  let isAsked = false
  let loadedPercent = 0
  let holder: Holder | undefined
  let turn = 0

  const errorOf = (message: string) => new Error(`play the game of ${gameUrl}: ${message}`)

  const ask = (asked: Ask) => {
    isAsked = true
    worker?.postMessage(asked)
  }

  const begin = () => {
    if (holder) {
      turn++
      ask({ kind: 'setup', setup: holder.setup, turn })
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

    isAsked = false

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
      isFree: () => isPlaying() && !isAsked,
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
          turn++
          ask({ kind: 'setup', setup, turn })
        } else {
          worker?.postMessage({ kind: 'change', setup, turn } satisfies Ask)
        }

        return isStart
      },
      reset: () => {
        if (isPlaying()) {
          turn++
          ask({ kind: 'reset', turn })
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

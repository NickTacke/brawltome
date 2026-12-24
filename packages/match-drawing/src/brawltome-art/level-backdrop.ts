// the backdrop an adapter has for the match it draws. whoever loads one gives its images back when the match is left

import { within } from '../within'
import type { Backdrop } from './backdrop'
import { releaseBackdrop } from './backdrop'

// the signal says when what it loads is no longer wanted
type Load = (signal: AbortSignal) => Promise<Backdrop | undefined>

export type LevelBackdrop = {
  // runs a load and keeps what it brings until the signal aborts. resolves when the load has ended, and rejects when
  // it failed
  follow: (load: Load, signal: AbortSignal) => Promise<void>
  // the one to draw now, if it is there
  shown: () => Backdrop | undefined
  isComing: () => boolean
  // resolves once no load is under way, however the last one ended
  settled: () => Promise<void>
}

// the backdrop that is held, until the match it is for is left
function holder() {
  let held: Backdrop | undefined

  const release = (backdrop: Backdrop) => {
    releaseBackdrop(backdrop)

    if (held === backdrop) {
      held = undefined
    }
  }

  const hold = (backdrop: Backdrop, signal: AbortSignal) => {
    if (signal.aborted) {
      release(backdrop)

      return
    }

    held = backdrop
    signal.addEventListener('abort', () => release(backdrop))
  }

  const clear = () => {
    held = undefined
  }

  return { hold, clear, shown: () => held }
}

// the last load that was started, while it is under way
function latestLoad() {
  let coming: Promise<void> | undefined

  const start = (loading: Promise<void>) => {
    // a second match may be loading its own by the time this one ends
    const end = () => {
      if (coming === ended) {
        coming = undefined
      }
    }

    const ended = loading.then(end, end)

    coming = ended

    return ended.then(() => loading)
  }

  return { start, isComing: () => coming !== undefined, settled: () => coming ?? Promise.resolve() }
}

export function levelBackdrop(): LevelBackdrop {
  const { hold, clear, shown } = holder()
  const { start, isComing, settled } = latestLoad()

  const loadAndHold = async (load: Load, signal: AbortSignal) => {
    const backdrop = await load(signal)

    if (backdrop) {
      hold(backdrop, signal)
    }
  }

  const follow = (load: Load, signal: AbortSignal) => {
    clear()

    return start(loadAndHold(load, signal))
  }

  return { follow, shown, isComing, settled }
}

// how long the art of a match leaves the backdrop to its stand-in, once its own level is there
const waitForStandInMs = 2500

// aborts when the match is left, and when its stand-in has a backdrop after all
function whileWithoutStandIn(standIn: LevelBackdrop, match: AbortSignal): AbortSignal {
  const needed = new AbortController()
  const end = () => needed.abort()

  if (match.aborted) {
    end()
  }

  match.addEventListener('abort', end)

  void standIn.settled().then(() => {
    if (standIn.shown()) {
      end()
    }
  })

  return needed.signal
}

// backdropAfter is what the art of a match draws: the backdrop its stand-in has, which is on the canvas already, so
// nothing moves as the art takes over. it loads one of its own when that has none, or is held up. a match never keeps
// two: the art's own goes when the stand-in's comes after all
export function backdropAfter(standIn: LevelBackdrop | undefined, waitMs = waitForStandInMs): LevelBackdrop {
  const own = levelBackdrop()

  if (!standIn) {
    return own
  }

  const loadUnlessThere = async (load: Load, signal: AbortSignal) => {
    await within(standIn.settled(), waitMs, signal)

    if (standIn.shown()) {
      return undefined
    }

    signal.throwIfAborted()

    return load(signal)
  }

  return {
    ...own,
    follow: (load, match) => own.follow((signal) => loadUnlessThere(load, signal), whileWithoutStandIn(standIn, match)),
    shown: () => standIn.shown() ?? own.shown(),
    isComing: () => !standIn.shown() && own.isComing(),
  }
}

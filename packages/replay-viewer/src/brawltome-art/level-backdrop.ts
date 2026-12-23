// the backdrop an adapter has for the match it draws. whoever loads one gives its images back when the match is left

import type { Backdrop } from './backdrop'
import { releaseBackdrop } from './backdrop'

type Load = () => Promise<Backdrop | undefined>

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

export function levelBackdrop(): LevelBackdrop {
  let held: Backdrop | undefined
  let coming: Promise<void> | undefined

  const hold = async (load: Load, signal: AbortSignal) => {
    const backdrop = await load()

    if (!backdrop) {
      return
    }

    if (signal.aborted) {
      releaseBackdrop(backdrop)

      return
    }

    held = backdrop

    signal.addEventListener('abort', () => {
      releaseBackdrop(backdrop)

      if (held === backdrop) {
        held = undefined
      }
    })
  }

  const follow = (load: Load, signal: AbortSignal) => {
    held = undefined

    const holding = hold(load, signal)

    // a second match may be loading its own by the time this one ends
    const end = () => {
      if (coming === ended) {
        coming = undefined
      }
    }

    const ended = holding.then(end, end)

    coming = ended

    return ended.then(() => holding)
  }

  return {
    follow,
    shown: () => held,
    isComing: () => coming !== undefined,
    settled: () => coming ?? Promise.resolve(),
  }
}

// backdropAfter is what the art of a match draws: the backdrop its stand-in has, which is on the canvas already, so
// nothing moves as the art takes over and a match never keeps two. it loads one of its own only when that has none
export function backdropAfter(standIn: LevelBackdrop | undefined): LevelBackdrop {
  const own = levelBackdrop()

  if (!standIn) {
    return own
  }

  const loadUnlessThere = async (load: Load, signal: AbortSignal) => {
    await standIn.settled()
    signal.throwIfAborted()

    return standIn.shown() ? undefined : load()
  }

  return {
    ...own,
    follow: (load, signal) => own.follow(() => loadUnlessThere(load, signal), signal),
    shown: () => standIn.shown() ?? own.shown(),
  }
}

import { useCallback, useEffect, useState } from 'react'
import { reportError, toError } from '../errors'
import { useLatest } from '../hooks/use-latest'
import { askAgainInMs } from './ask-again'
import type { ReplayAnswer } from './replay-answer'
import { isSettled, readReplayAnswer } from './replay-answer'

export type ReplaySource =
  | { status: 'loading' }
  // waitedMs: how long the viewer had waited on this replay when the answer came
  | { status: 'answered'; answer: ReplayAnswer; waitedMs: number }
  // the replay was still being parsed or drawn after ten minutes
  | { status: 'gave-up'; answer: ReplayAnswer }
  | { status: 'not-found' }
  | { status: 'unreachable' }

type SourceOptions = {
  src: string | undefined
  replay: ReplayAnswer | undefined
  onError: ((error: Error) => void) | undefined
}

// a route that is busy or rate limited is asked again on the usual schedule
const busyStatuses = new Set([429, 502, 503, 504])

export type Ask = (signal: AbortSignal) => Promise<ReplaySource | 'busy'>

async function readJson(response: Response, src: string): Promise<unknown> {
  try {
    return await response.json()
  } catch (error) {
    throw new Error(`load the replay at ${src}: the answer isn't json`, { cause: error })
  }
}

function askerFor(src: string): Ask {
  return async (signal) => {
    const response = await fetch(src, { signal, headers: { accept: 'application/json' } })

    if (response.status === 404) {
      return { status: 'not-found' }
    }

    if (busyStatuses.has(response.status)) {
      return 'busy'
    }

    if (!response.ok) {
      throw new Error(`load the replay at ${src}: HTTP ${response.status}`)
    }

    const answer = readReplayAnswer(await readJson(response, src))

    if (!answer) {
      throw new Error(`load the replay at ${src}: the answer isn't a replay`)
    }

    return { status: 'answered', answer, waitedMs: 0 }
  }
}

function initialSource(replay: ReplayAnswer | undefined): ReplaySource {
  return replay ? { status: 'answered', answer: replay, waitedMs: 0 } : { status: 'loading' }
}

// whether the viewer already plays this replay, which a fresh copy of the same answer must not restart
function isPlaying(source: ReplaySource, id: string | undefined): boolean {
  return source.status === 'answered' && source.answer.state === 'ready' && source.answer.id === id
}

type PollOptions = {
  ask: Ask
  // the answer the page already has, whose replay is asked for on the schedule rather than at once
  given: ReplayAnswer | undefined
  onSource: (source: ReplaySource) => void
  onError: (error: Error) => void
}

// runs an ask now, or once the tab is shown again, so a page left open in the background costs the partner's key
// nothing
function whenShown(run: () => void) {
  let isWaiting = false

  const onVisibilityChange = () => {
    if (isWaiting && document.visibilityState === 'visible') {
      isWaiting = false
      run()
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)

  return {
    request: () => {
      if (document.visibilityState === 'hidden') {
        isWaiting = true

        return
      }

      run()
    },
    stop: () => document.removeEventListener('visibilitychange', onVisibilityChange),
  }
}

function gaveUp(lastAnswer: ReplayAnswer | undefined): ReplaySource {
  return lastAnswer ? { status: 'gave-up', answer: lastAnswer } : { status: 'unreachable' }
}

// asks, then asks again on the schedule until the replay is ready or failed
export function poll(options: PollOptions): () => void {
  const controller = new AbortController()
  const startedAtMs = Date.now()
  let lastAnswer = options.given
  let timer: ReturnType<typeof setTimeout> | undefined
  const shown = whenShown(() => void ask())

  const scheduleNext = () => {
    const delayMs = askAgainInMs(Date.now() - startedAtMs)

    if (delayMs === null) {
      options.onSource(gaveUp(lastAnswer))

      return
    }

    timer = setTimeout(shown.request, delayMs)
  }

  const onAnswered = (source: ReplaySource) => {
    const waitedMs = Date.now() - startedAtMs

    options.onSource(source.status === 'answered' ? { ...source, waitedMs } : source)

    if (source.status === 'answered' && !isSettled(source.answer)) {
      lastAnswer = source.answer
      scheduleNext()
    }
  }

  const onFailed = (error: unknown) => {
    if (controller.signal.aborted) {
      return
    }

    options.onError(toError(error, 'load the replay'))

    // a replay already on its way is asked again, so one dropped request never loses it
    if (lastAnswer) {
      scheduleNext()

      return
    }

    options.onSource({ status: 'unreachable' })
  }

  async function ask() {
    try {
      const source = await options.ask(controller.signal)

      if (source === 'busy') {
        scheduleNext()

        return
      }

      onAnswered(source)
    } catch (error) {
      onFailed(error)
    }
  }

  if (options.given) {
    scheduleNext()
  } else {
    void ask()
  }

  return () => {
    controller.abort()
    clearTimeout(timer)
    shown.stop()
  }
}

// useReplaySource is the replay the viewer shows: the answer it was given, then what its src answers, asked again
// while the replay is parsed or drawn
export function useReplaySource(options: SourceOptions): { source: ReplaySource; retry: () => void } {
  const { src, replay } = options
  const [source, setSource] = useState<ReplaySource>(() => initialSource(replay))
  const [attempt, setAttempt] = useState(0)
  const onErrorRef = useLatest(options.onError)
  // a page that renders a new object for the same answer keeps the viewer where it is
  const replayKey = replay ? `${replay.id}:${replay.state}` : ''
  const replayRef = useLatest(replay)
  const sourceRef = useLatest(source)

  useEffect(() => {
    const given = replayRef.current

    if (isPlaying(sourceRef.current, given?.id)) {
      return
    }

    setSource(initialSource(given))

    if (!src || (given && isSettled(given))) {
      return
    }

    return poll({
      ask: askerFor(src),
      given,
      onSource: setSource,
      onError: (error) => reportError(onErrorRef.current, error),
    })
  }, [src, replayKey, attempt, onErrorRef, replayRef, sourceRef])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  return { source, retry }
}

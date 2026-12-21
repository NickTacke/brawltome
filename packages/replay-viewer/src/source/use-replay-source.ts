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

type Ask = (signal: AbortSignal) => Promise<ReplaySource | 'busy'>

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

    const answer = readReplayAnswer(await response.json())

    if (!answer) {
      throw new Error(`load the replay at ${src}: the answer isn't a replay`)
    }

    return { status: 'answered', answer, waitedMs: 0 }
  }
}

function initialSource(replay: ReplayAnswer | undefined): ReplaySource {
  return replay ? { status: 'answered', answer: replay, waitedMs: 0 } : { status: 'loading' }
}

type PollOptions = {
  ask: Ask
  startWithAsk: boolean
  onSource: (source: ReplaySource) => void
  onError: (error: Error) => void
}

// asks, then asks again on the schedule until the replay is ready or failed. a hidden tab waits to ask until it is
// shown again, so a page left open in the background costs the partner's key nothing
function poll(options: PollOptions): () => void {
  const controller = new AbortController()
  const startedAtMs = Date.now()
  let lastAnswer: ReplayAnswer | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let isAskWaiting = false

  const scheduleNext = () => {
    const waitedMs = Date.now() - startedAtMs
    const delayMs = askAgainInMs(waitedMs)

    if (delayMs === null) {
      options.onSource(lastAnswer ? { status: 'gave-up', answer: lastAnswer } : { status: 'unreachable' })

      return
    }

    timer = setTimeout(askWhenShown, delayMs)
  }

  const ask = async () => {
    try {
      const source = await options.ask(controller.signal)

      if (source === 'busy') {
        scheduleNext()

        return
      }

      const waitedMs = Date.now() - startedAtMs

      options.onSource(source.status === 'answered' ? { ...source, waitedMs } : source)

      if (source.status === 'answered' && !isSettled(source.answer)) {
        lastAnswer = source.answer
        scheduleNext()
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }

      options.onError(toError(error, 'load the replay'))
      options.onSource({ status: 'unreachable' })
    }
  }

  function askWhenShown() {
    if (document.visibilityState === 'hidden') {
      isAskWaiting = true

      return
    }

    void ask()
  }

  const onVisibilityChange = () => {
    if (isAskWaiting && document.visibilityState === 'visible') {
      isAskWaiting = false
      void ask()
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)

  if (options.startWithAsk) {
    void ask()
  } else {
    scheduleNext()
  }

  return () => {
    controller.abort()
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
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

  useEffect(() => {
    const given = replayRef.current

    setSource(initialSource(given))

    if (!src || (given && isSettled(given))) {
      return
    }

    return poll({
      ask: askerFor(src),
      startWithAsk: given === undefined,
      onSource: setSource,
      onError: (error) => reportError(onErrorRef.current, error),
    })
  }, [src, replayKey, attempt, onErrorRef, replayRef])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  return { source, retry }
}

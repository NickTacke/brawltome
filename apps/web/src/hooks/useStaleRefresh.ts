import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { PollDelay, RefreshPush, StaleRefreshSettlement } from '../lib/refresh-run'
import { resolvePollDelay, startRefreshRun } from '../lib/refresh-run'
import { isStale } from '../lib/staleness'

export interface RefreshStateInput {
  startedAt: number | null
  now: number
  maxRefreshMs: number
}

export interface RefreshState {
  isRefreshing: boolean
}

export function computeRefreshState(input: RefreshStateInput): RefreshState {
  if (input.startedAt === null) {
    return { isRefreshing: false }
  }

  const elapsed = input.now - input.startedAt

  if (elapsed > input.maxRefreshMs) {
    return { isRefreshing: false }
  }

  return { isRefreshing: true }
}

export {
  type PollDelay,
  type RefreshPush,
  RefreshTimeoutError,
  resolvePollDelay,
  type StaleRefreshSettlement,
} from '../lib/refresh-run'

interface UseStaleRefreshOptions<T> {
  initialData: T
  queryFn: () => Promise<T>
  shouldStart: (data: T) => boolean
  isDone: (prev: T, next: T) => boolean
  startSignal?: boolean
  /** Changing this while `startSignal` is true starts a fresh polling run from the current data. */
  runKey?: number
  /** Fixed delay, or a schedule computed from the elapsed time of the current run. */
  pollMs?: PollDelay
  /** Push channel opened for each run: it wakes the run for an immediate refetch. */
  push?: RefreshPush
  /** Polling schedule while the push channel is live; defaults to `pollMs`. */
  pushedPollMs?: PollDelay
  maxRefreshMs?: number
  onSettled?: (settlement: StaleRefreshSettlement) => void
}

interface UseStaleRefreshResult<T> {
  data: T
  isRefreshing: boolean
  error: Error | null
}

export function useStaleRefresh<T>(opts: UseStaleRefreshOptions<T>): UseStaleRefreshResult<T> {
  const [data, setData] = useState<T>(opts.initialData)
  const [error, setError] = useState<Error | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState<number>(0)
  const dataRef = useRef<T>(opts.initialData)
  const pollMs = opts.pollMs ?? 2_000
  const maxRefreshMs = opts.maxRefreshMs ?? 30_000

  // effect events read the latest options without restarting a run when the caller re-renders
  const shouldStart = useEffectEvent((current: T) => opts.shouldStart(current))
  const queryFn = useEffectEvent(() => opts.queryFn())
  const isDone = useEffectEvent((previous: T, next: T) => opts.isDone(previous, next))
  const onSettled = useEffectEvent((settlement: StaleRefreshSettlement) => opts.onSettled?.(settlement))
  const pollDelay = useEffectEvent((elapsedMs: number) => resolvePollDelay(pollMs, elapsedMs))

  const pushedPollDelay = useEffectEvent((elapsedMs: number) =>
    resolvePollDelay(opts.pushedPollMs ?? pollMs, elapsedMs),
  )

  const runSettings = useEffectEvent(() => ({
    hasPushedPoll: opts.pushedPollMs !== undefined,
    maxRefreshMs,
    push: opts.push,
  }))

  // biome-ignore lint/correctness/useExhaustiveDependencies: runKey intentionally restarts polling.
  useEffect(() => {
    if (opts.startSignal === false || !shouldStart(dataRef.current)) {
      return
    }

    const settings = runSettings()
    const start = Date.now()

    setError(null)
    setStartedAt(start)
    setNow(start)

    return startRefreshRun<T>({
      initial: dataRef.current,
      queryFn,
      isDone,
      pollMs: pollDelay,
      pushedPollMs: settings.hasPushedPoll ? pushedPollDelay : undefined,
      maxRefreshMs: settings.maxRefreshMs,
      push: settings.push,
      onData: (next) => {
        dataRef.current = next
        setData(next)
        setNow(Date.now())
      },
      onSettled: (settlement: StaleRefreshSettlement, settledError?: Error) => {
        if (settledError) {
          setError(settledError)
        }

        setNow(Date.now())
        if (settlement !== 'timeout') {
          setStartedAt(null)
        }

        onSettled(settlement)
      },
    })
  }, [opts.startSignal, opts.runKey])

  const { isRefreshing } = computeRefreshState({ startedAt, now, maxRefreshMs })

  return {
    data,
    isRefreshing,
    error,
  }
}

export { isStale }

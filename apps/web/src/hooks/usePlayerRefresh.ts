'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { getPlayerAction, refreshPlayerAction } from '@/app/player/[id]/actions'
import type { PlayerProfileView } from '@/components/player/player-view'
import { flushAnalytics, track } from '@/lib/analytics/browser'
import {
  abandonRefresh,
  clampRetries,
  clampWaitMs,
  createStateDeduper,
  isPageExit,
  refreshStateEvent,
} from '@/lib/analytics/refresh-events'
import { publicApiUrl } from '@/lib/api-url'
import { keepLastStanding } from '@/lib/player-reference'
import type { PendingPlayerSections } from '@/lib/player-refresh'
import {
  getPendingPlayerSections,
  hasCompletedPlayerRefresh,
  PLAYER_REFRESH_FALLBACK_POLL_MS,
  PLAYER_REFRESH_MAX_WAIT_MS,
  PLAYER_REFRESH_PUSHED_POLL_MS,
} from '@/lib/player-refresh'
import {
  createLatestRequestTracker,
  initialPlayerRefreshState,
  playerRefreshReducer,
  shouldRecheckOnVisible,
} from '@/lib/player-refresh-status'
import { createRefreshEventPush, playerRefreshEventsUrl } from '@/lib/refresh-events'
import { useCountdown } from './useCountdown'
import { useStaleRefresh } from './useStaleRefresh'

interface RefreshBaseline {
  data: PlayerProfileView | null
  pending: PendingPlayerSections
}

function baselineFor(data: PlayerProfileView | null): RefreshBaseline {
  return { data, pending: getPendingPlayerSections(data) }
}

/**
 * Drives a player profile refresh cycle: requests a refresh when data is stale, automatically retries
 * rate-limited/unavailable responses with a countdown, waits for fresh data, and re-checks staleness when the tab
 * becomes visible again. While a refresh is in progress the API's completion stream wakes the page to refetch the
 * moment the refresh settles; polling remains as a slow safety net, and as the fallback when the stream is unavailable.
 */
export function usePlayerRefresh({ id, initialData }: { id: string; initialData: PlayerProfileView | null }) {
  const [state, dispatch] = useReducer(playerRefreshReducer, initialPlayerRefreshState)
  const stateRef = useRef(state)
  const [baseline, setBaseline] = useState<RefreshBaseline>(() => baselineFor(initialData))
  const mountedRef = useRef(false)
  const initialCheckedRef = useRef(false)
  const tokenInFlightRef = useRef(false)
  const previousStatusRef = useRef(state.status)
  const cycleStartedAtRef = useRef(0)
  const retriesRef = useRef(0)
  const abandonedRef = useRef(false)
  const stateDeduperRef = useRef(createStateDeduper())
  const requestTrackerRef = useRef(createLatestRequestTracker())

  // listeners and callbacks that outlive a render read the latest committed state through refs
  useLayoutEffect(() => {
    stateRef.current = state
  })

  const lastStandingRef = useRef(initialData?.leaderboardStanding)

  const queryFn = useCallback(async () => {
    const next = keepLastStanding(lastStandingRef.current, await getPlayerAction(Number(id)))

    if (next?.leaderboardStanding !== undefined) {
      lastStandingRef.current = next.leaderboardStanding
    }

    return next
  }, [id])

  const push = useMemo(() => createRefreshEventPush(playerRefreshEventsUrl(publicApiUrl, Number(id))), [id])

  const { data, error } = useStaleRefresh<PlayerProfileView | null>({
    initialData,
    queryFn,
    shouldStart: () => true,
    isDone: (_previous, next) => hasCompletedPlayerRefresh(baseline.data, next, baseline.pending),
    startSignal: state.pollRun > 0,
    runKey: state.pollRun,
    pollMs: PLAYER_REFRESH_FALLBACK_POLL_MS,
    push,
    pushedPollMs: PLAYER_REFRESH_PUSHED_POLL_MS,
    maxRefreshMs: PLAYER_REFRESH_MAX_WAIT_MS,
    onSettled: (settlement) => {
      if (settlement === 'done') {
        track({
          name: 'refresh.completed',
          waitMs: clampWaitMs(performance.now() - cycleStartedAtRef.current),
          retries: clampRetries(retriesRef.current),
        })

        retriesRef.current = 0
      }

      dispatch({ type: 'pollSettled', settlement })
    },
  })

  const dataRef = useRef(data)

  useLayoutEffect(() => {
    dataRef.current = data
  })

  const request = useCallback(
    async (manual: boolean, token?: string) => {
      if (manual) {
        cycleStartedAtRef.current = performance.now()
        abandonedRef.current = false
        stateDeduperRef.current.reset()
        retriesRef.current = 0
      }

      const sequence = requestTrackerRef.current.start()
      // An older in-flight response must not overwrite the outcome of a newer request.
      const isCurrent = () => mountedRef.current && requestTrackerRef.current.isLatest(sequence)

      dispatch({ type: 'request', manual, now: Date.now() })
      try {
        const result = await refreshPlayerAction(Number(id), token)

        if (isCurrent()) {
          dispatch({ type: 'outcome', refresh: result.refresh, now: Date.now() })
        }
      } catch {
        if (isCurrent()) {
          dispatch({ type: 'requestFailed', now: Date.now() })
        }
      }
    },
    [id],
  )

  /** Starts a new cycle measured against the data currently on screen. */
  const startCycle = useCallback(() => {
    setBaseline(baselineFor(dataRef.current))
    void request(true)
  }, [request])

  useEffect(() => {
    mountedRef.current = true

    const abandon = () =>
      abandonRefresh(stateRef.current.status.kind, abandonedRef, performance.now() - cycleStartedAtRef.current, {
        track,
        flush: flushAnalytics,
      })

    const onPageHide = (event: PageTransitionEvent) => {
      if (isPageExit(event)) {
        abandon()
      }
    }

    window.addEventListener('pagehide', onPageHide)

    return () => {
      mountedRef.current = false
      window.removeEventListener('pagehide', onPageHide)
      abandon()
    }
  }, [])

  useEffect(() => {
    if (initialCheckedRef.current) {
      return
    }

    // only the first baseline decides, later cycles start their own request
    initialCheckedRef.current = true
    const { pending } = baseline

    if (!pending.ranked && !pending.stats) {
      return
    }

    void request(true)
  }, [request, baseline])

  const { status } = state
  const secondsLeft = useCountdown(status.kind === 'waiting' ? status.retryAt : null)

  useEffect(() => {
    const event = refreshStateEvent(previousStatusRef.current, status, Boolean(dataRef.current))

    previousStatusRef.current = status
    if (event && stateDeduperRef.current.allow(event)) {
      track(event)
    }
  }, [status])

  useEffect(() => {
    if (status.kind !== 'waiting') {
      return
    }

    const timeoutId = setTimeout(
      () => {
        retriesRef.current += 1
        void request(false)
      },
      Math.max(0, status.retryAt - Date.now()),
    )

    return () => clearTimeout(timeoutId)
  }, [status, request])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        return
      }

      if (!shouldRecheckOnVisible(stateRef.current, getPendingPlayerSections(dataRef.current), Date.now())) {
        return
      }

      startCycle()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [startCycle])

  const sendToken = useCallback(
    async (token: string) => {
      if (tokenInFlightRef.current || stateRef.current.status.kind !== 'verifying') {
        return
      }

      tokenInFlightRef.current = true
      try {
        await request(false, token)
      } finally {
        tokenInFlightRef.current = false
      }
    },
    [request],
  )

  // request turns its own failures into state, so the send never rejects
  const submitToken = useCallback((token: string) => void sendToken(token), [sendToken])

  const failVerification = useCallback(() => dispatch({ type: 'verificationFailed' }), [])

  return {
    data,
    error,
    status,
    isRefreshing: status.kind === 'requesting' || status.kind === 'polling',
    careerRefreshing: baseline.pending.stats,
    secondsLeft,
    retry: startCycle,
    submitToken,
    failVerification,
  }
}

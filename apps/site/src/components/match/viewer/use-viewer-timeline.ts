import type { ReplayTimelineInput } from '@brawltome/replay-viewer'
import { useCallback, useEffect, useState } from 'react'
import type { ViewerTimeline } from './viewer-answer'

function isTimeline(value: unknown): value is ReplayTimelineInput {
  if (typeof value !== 'object' || value === null || !('stepMs' in value) || !('state' in value)) {
    return false
  }

  return typeof value.stepMs === 'number' && Array.isArray(value.state)
}

// a dropped connection, a busy server or a rate limit often passes, so those are tried again after these waits
const retryDelaysMs = [1000, 3000]

class TimelineDownloadError extends Error {
  readonly isPassing: boolean

  constructor(message: string, isPassing: boolean) {
    super(message)
    this.isPassing = isPassing
  }
}

function parsedJson(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    return undefined
  }
}

async function fetchTimelineOnce(path: string, signal: AbortSignal): Promise<ReplayTimelineInput> {
  const response = await fetch(path, { signal }).catch((error: unknown) => {
    throw new TimelineDownloadError(`load the timeline at ${path}: ${String(error)}`, !signal.aborted)
  })

  if (!response.ok) {
    const isPassing = response.status >= 500 || response.status === 429

    throw new TimelineDownloadError(`load the timeline at ${path}: HTTP ${response.status}`, isPassing)
  }

  // a connection dropped during the body fails the read; a body that arrives whole but isn't json fails the parse
  const body = await response.text().catch((error: unknown) => {
    throw new TimelineDownloadError(`load the timeline at ${path}: ${String(error)}`, !signal.aborted)
  })

  const timeline = parsedJson(body)

  if (!isTimeline(timeline)) {
    throw new TimelineDownloadError(`load the timeline at ${path}: not a timeline`, false)
  }

  return timeline
}

function pause(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, delayMs)

    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
}

export async function fetchViewerTimeline(
  path: string,
  signal: AbortSignal,
  delaysMs: readonly number[] = retryDelaysMs,
): Promise<ReplayTimelineInput> {
  try {
    return await fetchTimelineOnce(path, signal)
  } catch (error) {
    const [delayMs, ...laterDelaysMs] = delaysMs
    const isPassing = error instanceof TimelineDownloadError && error.isPassing

    if (delayMs === undefined || !isPassing || signal.aborted) {
      throw error
    }

    await pause(delayMs, signal)

    return fetchViewerTimeline(path, signal, laterDelaysMs)
  }
}

type Answer = { path: string; timeline: ViewerTimeline }

const loading: ViewerTimeline = { state: 'loading' }
const none: ViewerTimeline = { state: 'none' }

// the match's full timeline, downloaded once per address; none for a match without one. retry downloads one that
// failed again
export function useViewerTimeline(path: string | null): { timeline: ViewerTimeline; retry: () => void } {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setAnswer(null)
    setAttempt((count) => count + 1)
  }, [])

  useEffect(() => {
    if (!path) {
      return
    }

    const controller = new AbortController()

    fetchViewerTimeline(path, controller.signal)
      .then((timeline) => {
        if (!controller.signal.aborted) {
          setAnswer({ path, timeline: { state: 'ready', timeline } })
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        console.error(error)
        setAnswer({ path, timeline: { state: 'failed' } })
      })

    return () => controller.abort()
  }, [path, attempt])

  if (!path) {
    return { timeline: none, retry }
  }

  // an answer for an earlier address says nothing about this one
  return { timeline: answer?.path === path ? answer.timeline : loading, retry }
}

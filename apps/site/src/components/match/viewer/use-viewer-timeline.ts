import type { ReplayTimelineInput } from '@brawltome/replay-viewer'
import { useEffect, useState } from 'react'
import type { ViewerTimeline } from './viewer-answer'

function isTimeline(value: unknown): value is ReplayTimelineInput {
  if (typeof value !== 'object' || value === null || !('stepMs' in value) || !('state' in value)) {
    return false
  }

  return typeof value.stepMs === 'number' && Array.isArray(value.state)
}

export async function fetchViewerTimeline(path: string, signal: AbortSignal): Promise<ReplayTimelineInput> {
  const response = await fetch(path, { signal })

  if (!response.ok) {
    throw new Error(`load the timeline at ${path}: HTTP ${response.status}`)
  }

  const timeline: unknown = await response.json()

  if (!isTimeline(timeline)) {
    throw new Error(`load the timeline at ${path}: not a timeline`)
  }

  return timeline
}

type Answer = { path: string; timeline: ViewerTimeline }

const loading: ViewerTimeline = { state: 'loading' }
const none: ViewerTimeline = { state: 'none' }

// the match's full timeline, downloaded once per address; none for a match without one
export function useViewerTimeline(path: string | null): ViewerTimeline {
  const [answer, setAnswer] = useState<Answer | null>(null)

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
  }, [path])

  if (!path) {
    return none
  }

  // an answer for an earlier address says nothing about this one
  return answer?.path === path ? answer.timeline : loading
}

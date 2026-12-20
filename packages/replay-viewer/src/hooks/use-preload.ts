import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { useEffect, useState } from 'react'
import type { ArtAdapter } from '../art-adapter'
import { useLatest } from './use-latest'

export type PreloadState = 'loading' | 'ready'

export function toError(error: unknown, what: string): Error {
  return error instanceof Error ? error : new Error(`${what}: ${String(error)}`)
}

// reports through onError, or as an uncaught error when the page passes none, so a broken adapter is never silent
export function reportError(onError: ((error: Error) => void) | undefined, error: Error): void {
  if (onError) {
    onError(error)

    return
  }

  globalThis.reportError(error)
}

// runs the adapter's preload for a timeline. a failed preload still ends in ready: the viewer plays without the art
export function usePreload(
  art: ArtAdapter,
  timeline: ReplayTimelineInput,
  onError: ((error: Error) => void) | undefined,
): PreloadState {
  const [loaded, setLoaded] = useState<{ art: ArtAdapter; timeline: ReplayTimelineInput } | null>(null)
  const onErrorRef = useLatest(onError)

  useEffect(() => {
    if (!art.preload) {
      return
    }

    const controller = new AbortController()
    const finish = () => setLoaded({ art, timeline })

    art.preload(timeline, controller.signal).then(finish, (error: unknown) => {
      if (controller.signal.aborted) {
        return
      }

      reportError(onErrorRef.current, toError(error, 'preload the art'))
      finish()
    })

    return () => controller.abort()
  }, [art, timeline, onErrorRef])

  if (!art.preload) {
    return 'ready'
  }

  return loaded?.art === art && loaded.timeline === timeline ? 'ready' : 'loading'
}

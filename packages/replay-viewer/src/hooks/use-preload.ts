import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { useEffect, useState } from 'react'
import type { ArtAdapter } from '../art-adapter'
import { reportError, toError } from '../errors'
import { useLatest } from './use-latest'

export type PreloadState = 'loading' | 'ready'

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
    const { signal } = controller

    const finish = () => {
      // a preload for an art or timeline the viewer no longer shows settles into nothing
      if (!signal.aborted) {
        setLoaded({ art, timeline })
      }
    }

    art.preload(timeline, signal).then(finish, (error: unknown) => {
      if (!signal.aborted) {
        reportError(onErrorRef.current, toError(error, 'preload the art'))
      }

      finish()
    })

    return () => controller.abort()
  }, [art, timeline, onErrorRef])

  if (!art.preload) {
    return 'ready'
  }

  return loaded?.art === art && loaded.timeline === timeline ? 'ready' : 'loading'
}

import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { ArtAdapter } from '@brawltome/replay-drawing'
import { reportError, toError } from '@brawltome/replay-drawing'
import { useEffect, useState } from 'react'
import { useLatest } from './use-latest'

export type PreloadState = 'loading' | 'ready' | 'failed'

// runs the adapter's preload for a timeline. a failed preload leaves that art with nothing to draw the match with.
// no adapter is art that is still on its way
export function usePreload(
  art: ArtAdapter | undefined,
  timeline: ReplayTimelineInput,
  onError: ((error: Error) => void) | undefined,
): PreloadState {
  const [loaded, setLoaded] = useState<{
    art: ArtAdapter
    timeline: ReplayTimelineInput
    state: 'ready' | 'failed'
  } | null>(null)

  const onErrorRef = useLatest(onError)

  useEffect(() => {
    if (!art?.preload) {
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    const finish = (state: 'ready' | 'failed') => {
      // a preload for an art or timeline the viewer no longer shows settles into nothing
      if (!signal.aborted) {
        setLoaded({ art, timeline, state })
      }
    }

    art.preload(timeline, signal).then(
      () => finish('ready'),
      (error: unknown) => {
        if (!signal.aborted) {
          reportError(onErrorRef.current, toError(error, 'preload the art'))
        }

        finish('failed')
      },
    )

    return () => controller.abort()
  }, [art, timeline, onErrorRef])

  if (!art) {
    return 'loading'
  }

  if (!art.preload) {
    return 'ready'
  }

  return loaded?.art === art && loaded.timeline === timeline ? loaded.state : 'loading'
}

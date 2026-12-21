import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { leadInMs } from '../review/use-review'
import { useOnChange } from '../use-on-change'
import type { WatchRequest } from '../watch-moment'
import { useWatchRequest } from '../watch-moment'

// a watch button scrolls to the stage at once and plays from a little before the moment as soon as the viewer has a
// replay; until then there is nothing to play from
export function useViewerWatch(
  frameRef: RefObject<HTMLDivElement | null>,
  playFrom: ((timeMs: number) => void) | null,
) {
  const request = useWatchRequest()
  const servedRef = useRef<WatchRequest | null>(null)

  useOnChange(request, (asked) => {
    if (asked) {
      frameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })

  useEffect(() => {
    if (!request || !playFrom || servedRef.current === request) {
      return
    }

    servedRef.current = request
    playFrom(Math.max(request.timeMs - leadInMs, 0))
  }, [request, playFrom])
}

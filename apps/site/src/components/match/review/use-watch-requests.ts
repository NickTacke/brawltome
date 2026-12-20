import type { RefObject } from 'react'
import type { Playback } from '../stage/use-playback'
import { useOnChange } from '../use-on-change'
import { useWatchRequest } from '../watch-moment'
import { leadInMs } from './use-review'

export function useWatchRequests(
  frameRef: RefObject<HTMLDivElement | null>,
  playback: Playback,
  seekByHand: (timeMs: number) => void,
) {
  const request = useWatchRequest()

  // only on a new request; seeking and playing don't change what was asked for
  useOnChange(request, (asked) => {
    if (!asked) {
      return
    }

    seekByHand(Math.max(asked.timeMs - leadInMs, 0))
    playback.play()
    frameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

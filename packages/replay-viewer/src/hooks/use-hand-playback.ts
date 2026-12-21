import { useLatest } from './use-latest'
import type { Playback } from './use-playback'

// useHandPlayback is the playback the viewer's own controls and keys use: the same, but each seek they make is also
// reported to the page with the step it moved to, after the move. the clock and the page's own handle calls are never
// reported
export function useHandPlayback(playback: Playback, onSeek: ((step: number) => void) | undefined): Playback {
  const onSeekRef = useLatest(onSeek)

  const report = (step: number) => {
    onSeekRef.current?.(step)

    return step
  }

  const toggle = () => {
    const restarted = playback.toggle()

    return restarted === undefined ? undefined : report(restarted)
  }

  return {
    ...playback,
    seek: (step) => report(playback.seek(step)),
    stepBy: (steps) => report(playback.stepBy(steps)),
    toggle,
  }
}

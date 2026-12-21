import type { Timeline } from '@brawltome/replay-core'
import { clampStep } from '@brawltome/replay-core'
import { useMemo } from 'react'
import { useLatest } from './use-latest'
import type { Playback } from './use-playback'

// useHandPlayback is the playback the viewer's own controls and keys use: the same, but each seek they make is also
// reported to the page, after the move. the clock and the page's own handle calls are never reported
export function useHandPlayback(
  playback: Playback,
  timeline: Timeline,
  onSeek: ((step: number) => void) | undefined,
): Playback {
  const onSeekRef = useLatest(onSeek)

  return useMemo(() => {
    const report = (step: number) => onSeekRef.current?.(clampStep(timeline, step))

    return {
      ...playback,
      seek: (step) => {
        playback.seek(step)
        report(step)
      },
      stepBy: (steps) => {
        const landed = Math.round(playback.step) + steps

        playback.stepBy(steps)
        report(landed)
      },
    }
  }, [playback, timeline, onSeekRef])
}

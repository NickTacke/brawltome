import type { Timeline } from '@brawltome/replay-core'
import { movedTo } from '../video/stretch'
import type { SavedVideo } from '../video/use-saved-video'
import type { Playback } from './use-playback'

type Steered = { playback: Playback; video: SavedVideo; timeline: Timeline }

// what a press or a drag on the viewer's own seek line does: while a clip is picked it moves the clip there
export function lineSeek({ playback, video, timeline }: Steered): Playback['seek'] {
  const { state } = video

  if (state.status !== 'picking') {
    return playback.seek
  }

  return (step) => playback.seek(video.move(movedTo(timeline, state.stretch, step))?.fromStep ?? step)
}

// what the viewer's keys do: while a clip is picked they step through it, and one that goes to another part of the
// match, such as the next KO, takes the clip along
export function keyPlayback(steered: Steered): Playback {
  const { playback, video } = steered
  const { state } = video

  if (state.status !== 'picking') {
    return playback
  }

  const { fromStep, toStep } = state.stretch
  const isInside = (step: number) => step >= fromStep && step < toStep

  return {
    ...playback,
    seek: (step) => (isInside(step) ? playback.seek(step) : lineSeek(steered)(step)),
    stepBy: (steps) => {
      const step = Math.round(playback.step) + steps

      playback.setPlaying(false)

      return playback.seek(Math.min(Math.max(step, fromStep), toStep - 1))
    },
  }
}

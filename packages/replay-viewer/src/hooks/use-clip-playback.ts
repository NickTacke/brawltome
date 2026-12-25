import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { Stretch } from '../video/stretch'
import type { SaveState } from '../video/use-saved-video'
import { useIsomorphicLayoutEffect, useLatest } from './use-latest'
import type { Playback } from './use-playback'

type ClipPlayback = {
  state: SaveState
  playback: Playback
  // what the timeline was made from: another match has nothing to go back to
  resetKey: unknown
  withinRef: RefObject<Stretch | null>
}

// where the replay was before a clip was picked, and in which match
type Before = { step: number; resetKey: unknown }

// plays a clip over and over while it is picked, and rests on its start while it is saved. one that is cancelled takes
// the replay back to where it was. it has to come after the page was told of the clip, so the page knows what this
// playing is for
export function useClipPlayback({ state, playback, resetKey, withinRef }: ClipPlayback): void {
  const nowRef = useLatest({ state, playback, resetKey })
  const { status } = state
  const picked = status === 'picking' ? state.stretch : null
  const clipRef = useRef<Stretch | null>(null)
  const beforeRef = useRef<Before | null>(null)
  const lastStatusRef = useRef<SaveState['status']>('idle')

  useIsomorphicLayoutEffect(() => {
    withinRef.current = picked
    clipRef.current = picked ?? clipRef.current
  }, [picked, withinRef])

  useEffect(() => {
    const { playback: now, resetKey: match } = nowRef.current
    const { current: clip } = clipRef
    const { current: before } = beforeRef
    const { current: last } = lastStatusRef

    lastStatusRef.current = status

    if (clip === null) {
      return
    }

    // one that failed and is moved again is shown where it is moved to
    if (status === 'picking' && before === null) {
      beforeRef.current = { step: now.step, resetKey: match }
      now.setPlaying(true)
      now.seek(clip.fromStep)
    }

    if (status === 'saving' && last === 'picking') {
      now.setPlaying(false)
      now.seek(clip.fromStep)
    }

    if (status !== 'idle') {
      return
    }

    clipRef.current = null
    beforeRef.current = null

    // someone who watched on while it was saved stays where they are
    const isUntouched = last === 'picking' || (last !== 'saved' && now.step === clip.fromStep)

    if (before && before.resetKey === match && isUntouched) {
      now.setPlaying(false)
      now.seek(before.step)
    }
  }, [status, nowRef])
}

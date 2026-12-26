import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLatest } from '../use-latest'
import type { Clip } from './clip'
import type { Pointed } from './pointing'
import { createPointing } from './pointing'

type Play = (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => void

type Shown = {
  pointed: Pointed | null
  // the film says which of the mark's clips it is at, for a press on the mark to play the same one
  onClip: (clip: Clip) => void
}

// the mark that is pointed at, for the film that plays it
export const PointedContext = createContext<Shown>({ pointed: null, onClip: () => {} })

// what is pointed at, and what the page's marks need to say so and to play their clips in the replay
export function usePointing(play: Play) {
  const [pointed, setPointed] = useState<Pointed | null>(null)
  const [control] = useState(() => createPointing(setPointed))
  const currentRef = useRef<Clip | null>(null)
  const playRef = useLatest(play)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        control.close()
      }
    }

    window.addEventListener('scroll', control.scrolled, { passive: true })
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('scroll', control.scrolled)
      window.removeEventListener('keydown', onKeyDown)
      control.close()
    }
  }, [control])

  const marks = useMemo(
    () => ({
      control,
      play: (...pressed: Parameters<Play>) => playRef.current(...pressed),
      current: () => currentRef.current,
    }),
    [control, playRef],
  )

  const onClip = useCallback((clip: Clip) => {
    currentRef.current = clip
  }, [])

  const shown = useMemo(() => ({ pointed, onClip }), [pointed, onClip])

  return { pointed, marks, shown }
}

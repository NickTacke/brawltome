import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLatest } from '../use-latest'
import type { Clip } from './clip'
import type { MiniShown } from './mini-control'
import { createMiniControl } from './mini-control'

type Play = (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => void

// what the mini player shows, and what the page's marks need to open it and to play its clips in the replay
export function useMiniPlayer(play: Play) {
  const [shown, setShown] = useState<MiniShown | null>(null)
  const [control] = useState(() => createMiniControl(setShown))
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

  return { shown, marks, onClip }
}

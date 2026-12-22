import { useCallback, useEffect, useRef } from 'react'

// gives the keyboard's focus back to a viewer that lost it to Try again while nothing could play: the frame the
// button stood in is replaced when the replay arrives, so the focus is handed to the play button that comes with it.
// a reader who has moved on to something else on the page keeps their place
export function useFocusReturn(canPlay: boolean): (viewer: Element) => void {
  const hostRef = useRef<Element | null>(null)

  useEffect(() => {
    const host = hostRef.current
    const focused = document.activeElement

    if (!host || !canPlay) {
      return
    }

    if (focused && focused !== document.body && !host.contains(focused)) {
      hostRef.current = null

      return
    }

    const play = host.querySelector<HTMLElement>('.btv .btv-play:not(:disabled)')

    if (play) {
      play.focus()
      hostRef.current = null
    }
  }, [canPlay])

  // the viewer itself goes with the frame, so what is kept is where it stands
  return useCallback((viewer: Element) => {
    hostRef.current = viewer.parentElement
  }, [])
}

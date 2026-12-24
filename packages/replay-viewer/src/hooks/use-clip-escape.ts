import type { RefObject } from 'react'
import { useEffect } from 'react'
import { pressKeepingFocus } from '../ui/StageNote'
import { useLatest } from './use-latest'

// lets go of a clip on Escape, wherever the focus is, as picking one also happens in the page round the viewer. a dialog
// the viewer sits in stays open, but one that is elsewhere still gets its key
export function useClipEscape(rootRef: RefObject<HTMLElement | null>, isPicking: boolean, cancel: () => void): void {
  const cancelRef = useLatest(cancel)

  useEffect(() => {
    if (!isPicking) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const { activeElement } = document
      const isInside = activeElement instanceof HTMLElement && rootRef.current?.contains(activeElement)

      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }

      if (!isInside) {
        cancelRef.current()

        return
      }

      event.preventDefault()
      event.stopPropagation()
      pressKeepingFocus(activeElement, cancelRef.current)
    }

    // capture, so it runs before a host dialog's own Escape handler
    window.addEventListener('keydown', onKeyDown, true)

    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [rootRef, isPicking, cancelRef])
}

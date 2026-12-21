import type { RefObject } from 'react'
import { useEffect } from 'react'

function leaveFocus(event: MouseEvent): void {
  // a press by key counts as a click too, without a click count
  if (event.detail > 0 && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

// a click leaves the keys to the replay, so Space right after one pauses it. a control reached by key keeps its focus
export function useFocusRelease(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current

    element?.addEventListener('click', leaveFocus)

    return () => element?.removeEventListener('click', leaveFocus)
  }, [ref])
}

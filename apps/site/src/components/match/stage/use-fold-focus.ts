import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'

// folding removes the lanes' own controls, so focus on one would fall to the page; it moves to the fold button instead
export function useFoldFocus(
  groupRef: RefObject<HTMLElement | null>,
  foldButtonRef: RefObject<HTMLElement | null>,
  isFolded: boolean,
) {
  const lastFocused = useRef<Element | null>(null)

  useEffect(() => {
    const group = groupRef.current

    if (!group) {
      return
    }

    const remember = (event: FocusEvent) => {
      lastFocused.current = event.target instanceof Element ? event.target : null
    }

    group.addEventListener('focusin', remember)

    return () => group.removeEventListener('focusin', remember)
  }, [groupRef])

  useLayoutEffect(() => {
    const focused = lastFocused.current
    const isFocusOnPage = document.activeElement === null || document.activeElement === document.body
    const isFocusLost = focused !== null && !focused.isConnected && isFocusOnPage

    if (!isFocusLost) {
      return
    }

    lastFocused.current = null
    foldButtonRef.current?.focus()
  }, [isFolded, foldButtonRef])
}

import { useEffect, useRef } from 'react'

// puts the focus on a part once, when it shows up. a ref callback would take the focus back on every render
export function useFocusOnShow<Part extends HTMLElement>(isWanted = true) {
  const part = useRef<Part>(null)

  useEffect(() => {
    if (isWanted) {
      part.current?.focus({ focusVisible: false })
    }
  }, [isWanted])

  return part
}

// where typing brings up a keyboard over half the screen
export function isTouchScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
}

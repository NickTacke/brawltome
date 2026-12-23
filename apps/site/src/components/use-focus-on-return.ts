import { useEffect, useRef } from 'react'

// gives the focus back to the part that opened something once that closes, where the focus would be lost with it
export function useFocusOnReturn<Part extends HTMLElement>(isAway: boolean) {
  const part = useRef<Part>(null)
  const wasAway = useRef(isAway)

  useEffect(() => {
    if (wasAway.current && !isAway) {
      part.current?.focus({ focusVisible: false })
    }

    wasAway.current = isAway
  }, [isAway])

  return part
}

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// the element's height in CSS pixels, kept up to date as it resizes; 0 before it is measured or without one
export function useElementHeight(ref: RefObject<HTMLElement | null>): number {
  const [heightPx, setHeightPx] = useState(0)

  useEffect(() => {
    const element = ref.current

    if (!element || typeof ResizeObserver === 'undefined') {
      return
    }

    const measure = () => setHeightPx(element.getBoundingClientRect().height)
    const observer = new ResizeObserver(measure)

    measure()
    observer.observe(element)

    return () => observer.disconnect()
  }, [ref])

  return heightPx
}

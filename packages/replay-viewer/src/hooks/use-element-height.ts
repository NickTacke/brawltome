import { useState } from 'react'
import { useIsomorphicLayoutEffect } from './use-latest'

// the element's height in CSS pixels, kept up to date as it resizes; 0 before it is measured or without one
export function useElementHeight(element: HTMLElement | null): number {
  const [heightPx, setHeightPx] = useState(0)

  useIsomorphicLayoutEffect(() => {
    if (!element) {
      return
    }

    const measure = () => setHeightPx(element.getBoundingClientRect().height)

    measure()

    // without a ResizeObserver the first height is all there is
    if (typeof ResizeObserver === 'undefined') {
      return
    }

    const observer = new ResizeObserver(measure)

    // with its padding, which fullscreen changes while the content keeps its size
    observer.observe(element, { box: 'border-box' })

    return () => observer.disconnect()
  }, [element])

  return heightPx
}

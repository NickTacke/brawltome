import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from './prefers-reduced-motion'

// brings a part that opened near the edge of the screen into view whole, so none of it has to be looked for
export function useWholeInView<Part extends HTMLElement>() {
  const part = useRef<Part>(null)

  useEffect(() => {
    part.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [])

  return part
}

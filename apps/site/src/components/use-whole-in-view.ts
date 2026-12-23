import { useEffect, useRef } from 'react'

// brings a part that opened near the edge of the screen into view whole, so none of it has to be looked for
export function useWholeInView<Part extends HTMLElement>() {
  const part = useRef<Part>(null)

  useEffect(() => {
    const isMotionReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    part.current?.scrollIntoView({ block: 'nearest', behavior: isMotionReduced ? 'auto' : 'smooth' })
  }, [])

  return part
}

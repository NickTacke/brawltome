import type { MouseEvent } from 'react'
import { useEffect, useRef, useState } from 'react'

// the plot's top and the pointer are also kept on the screen, for a readout that can't open inside its box
export type PlotHover = { share: number; leftPx: number; screenX: number; plotTopPx: number }

export function usePlotHover() {
  const plotRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<PlotHover | null>(null)
  const isHovering = hover !== null

  // a scroll moves the plot from under a still pointer, and the readout with its place on the screen would stay
  useEffect(() => {
    if (!isHovering) {
      return
    }

    const clear = () => setHover(null)

    window.addEventListener('scroll', clear, { capture: true, passive: true })

    return () => window.removeEventListener('scroll', clear, { capture: true })
  }, [isHovering])

  function track(event: MouseEvent) {
    const box = plotRef.current?.getBoundingClientRect()

    if (!box || box.width === 0 || event.clientX < box.left || event.clientX > box.right) {
      setHover(null)

      return
    }

    const leftPx = event.clientX - box.left

    setHover({ share: leftPx / box.width, leftPx, screenX: event.clientX, plotTopPx: box.top })
  }

  return { plotRef, hover, track, clear: () => setHover(null) }
}

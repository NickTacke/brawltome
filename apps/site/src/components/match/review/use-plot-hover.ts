import type { MouseEvent } from 'react'
import { useRef, useState } from 'react'

export type PlotHover = { share: number; leftPx: number }

export function usePlotHover() {
  const plotRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<PlotHover | null>(null)

  function track(event: MouseEvent) {
    const box = plotRef.current?.getBoundingClientRect()

    if (!box || box.width === 0 || event.clientX < box.left || event.clientX > box.right) {
      setHover(null)

      return
    }

    const leftPx = event.clientX - box.left

    setHover({ share: leftPx / box.width, leftPx })
  }

  return { plotRef, hover, track, clear: () => setHover(null) }
}

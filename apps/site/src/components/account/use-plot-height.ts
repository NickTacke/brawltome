import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { readRootFontSizePx } from '../root-font-size'

// the height of a plot in rem, null until the browser has laid it out
export function usePlotHeightRem(plotRef: RefObject<HTMLElement | null>): number | null {
  const [heightRem, setHeightRem] = useState<number | null>(null)

  useEffect(() => {
    const plot = plotRef.current

    if (!plot) {
      return
    }

    const measure = () => setHeightRem(plot.getBoundingClientRect().height / readRootFontSizePx())
    const observer = new ResizeObserver(measure)

    measure()
    observer.observe(plot)

    return () => observer.disconnect()
  }, [plotRef])

  return heightRem
}

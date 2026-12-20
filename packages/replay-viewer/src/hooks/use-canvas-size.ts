import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

export type CanvasSize = { width: number; height: number; pixelRatio: number }

const noSize: CanvasSize = { width: 0, height: 0, pixelRatio: 1 }

// the element's size in CSS pixels and the screen's pixel ratio, kept up to date as it resizes
export function useCanvasSize(ref: RefObject<HTMLElement | null>): CanvasSize {
  const [size, setSize] = useState(noSize)

  useEffect(() => {
    const element = ref.current

    if (!element) {
      return
    }

    const measure = () => {
      const box = element.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1

      setSize((last) => {
        const isSame = last.width === box.width && last.height === box.height && last.pixelRatio === pixelRatio

        return isSame ? last : { width: box.width, height: box.height, pixelRatio }
      })
    }

    measure()

    if (typeof ResizeObserver === 'undefined') {
      return
    }

    const observer = new ResizeObserver(measure)

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref])

  return size
}

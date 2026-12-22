import { useEffect, useState } from 'react'

// the width an element has on the page, 0 until it is there
export function useBoxWidth(box: HTMLElement | null): number {
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!box) {
      return
    }

    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))

    observer.observe(box)

    return () => observer.disconnect()
  }, [box])

  return width
}

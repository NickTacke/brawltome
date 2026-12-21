import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// how far below the screen the figure starts loading, so its pictures are there when it scrolls in
const margin = '800px'

// true once the element has come near the screen, and from then on
export function useNearView(ref: RefObject<Element | null>): boolean {
  const [isNear, setIsNear] = useState(false)

  useEffect(() => {
    const element = ref.current

    if (!element || isNear) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNear(true)
        }
      },
      { rootMargin: margin },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref, isNear])

  return isNear
}

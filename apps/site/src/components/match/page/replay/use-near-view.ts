import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// how far off the figure starts loading, so its pictures are there when it scrolls in
const margin = '800px'

// marks a list that scrolls on its own. the margin round the screen says nothing of what such a list still hides
export const ownScroll = { 'data-own-scroll': true }

// true once the element has come near the screen, or near what its list shows, and from then on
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
      { root: element.closest('[data-own-scroll]'), rootMargin: margin },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref, isNear])

  return isNear
}

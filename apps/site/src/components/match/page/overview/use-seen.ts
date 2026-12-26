import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// whether the element has been in the window yet. unknown until the page can tell, and for one that was in the window
// from the start, so nothing that is already looked at changes
export type Seen = 'unknown' | 'waiting' | 'seen'

export function useSeen(ref: RefObject<HTMLElement | null>): Seen {
  const [seen, setSeen] = useState<Seen>('unknown')

  useEffect(() => {
    const element = ref.current

    if (!element) {
      return
    }

    let wasWaiting = false

    const observer = new IntersectionObserver(
      (entries) => {
        const isInWindow = entries.some(({ isIntersecting }) => isIntersecting)

        if (!isInWindow) {
          wasWaiting = true
          setSeen('waiting')

          return
        }

        if (wasWaiting) {
          setSeen('seen')
        }

        observer.disconnect()
      },
      // a share of the window and not of the element, which may be too tall to ever show much of itself
      { rootMargin: '-15% 0px' },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref])

  return seen
}

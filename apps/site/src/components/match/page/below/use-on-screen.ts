import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useLatest } from '../use-latest'

// this much of it has to be seen for it to count as on the screen
const seenShare = 0.25

// says when the element has left the screen
export function useOnLeftScreen(ref: RefObject<Element | null>, onLeft: () => void): void {
  const onLeftRef = useLatest(onLeft)

  useEffect(() => {
    const element = ref.current

    if (!element) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => !entry.isIntersecting)) {
          onLeftRef.current()
        }
      },
      { threshold: seenShare },
    )

    observer.observe(element)

    return () => observer.disconnect()
  }, [ref, onLeftRef])
}

import { useLayoutEffect, useRef } from 'react'
import type { MiniShown } from './mini-control'
import { placeMini } from './mini-place'

// puts the player by the mark. it glides from one mark to the next, and appears in place when it was closed
export function useMiniPlace(shown: MiniShown | null) {
  const boxRef = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)

  useLayoutEffect(() => {
    const box = boxRef.current

    if (!box || !shown) {
      wasOpen.current = false

      return
    }

    const { left, right, bottom } = shown.mark.getBoundingClientRect()
    // marks that stand in rows under each other have it over all of them, so it hides none
    const { top } = (shown.mark.closest('[data-mini-over]') ?? shown.mark).getBoundingClientRect()
    const mark = { left, top, right, bottom, atX: shown.atX ?? (left + right) / 2 }
    const size = { width: box.offsetWidth, height: box.offsetHeight }
    const place = placeMini(mark, size, { width: window.innerWidth, height: window.innerHeight })

    box.dataset.gliding = String(wasOpen.current)
    box.style.translate = `${Math.round(place.left)}px ${Math.round(place.top)}px`
    wasOpen.current = true
  }, [shown])

  return boxRef
}

import type { MouseEvent } from 'react'
import { useRef } from 'react'

const realMovePx = 6

// a tile that turns up under a resting pointer, as after a save, shows nothing: a preview takes a move across it
export function useHoverPreview(onPreview: () => void, onPreviewEnd: () => void) {
  const entry = useRef<{ x: number; y: number } | null>(null)
  const isPreviewing = useRef(false)

  function enter(event: MouseEvent) {
    entry.current = { x: event.clientX, y: event.clientY }
  }

  function move(event: MouseEvent) {
    if (isPreviewing.current || !entry.current) {
      return
    }

    const movedPx = Math.hypot(event.clientX - entry.current.x, event.clientY - entry.current.y)

    if (movedPx >= realMovePx) {
      isPreviewing.current = true
      onPreview()
    }
  }

  function leave() {
    entry.current = null
    isPreviewing.current = false
    onPreviewEnd()
  }

  return { onMouseEnter: enter, onMouseMove: move, onMouseLeave: leave }
}

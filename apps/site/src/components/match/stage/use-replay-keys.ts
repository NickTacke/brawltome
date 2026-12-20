import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'

// in view before the page's keys belong to the replay
const visibleShare = 0.4
const fields = 'input, textarea, select, [contenteditable="true"], [role="listbox"], [role="menu"], [role="combobox"]'

// a modified key is the browser's or the system's (find, history, tabs)
function isBusyElsewhere(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return true
  }

  if (!(event.target instanceof Element)) {
    return false
  }

  const isPressingButton = event.target.closest('button, a') !== null && (event.key === ' ' || event.key === 'Enter')

  return isPressingButton || event.target.closest(fields) !== null
}

// needs no focus, only the replay on screen; onKey returns whether it used the key
export function useReplayKeys(frameRef: RefObject<HTMLElement | null>, onKey: (event: KeyboardEvent) => boolean) {
  const handlerRef = useRef(onKey)

  useLayoutEffect(() => {
    handlerRef.current = onKey
  }, [onKey])

  useEffect(() => {
    const frame = frameRef.current

    if (!frame) {
      return
    }

    let isOnScreen = false

    const observer = new IntersectionObserver(
      ([entry]) => {
        isOnScreen = entry?.isIntersecting ?? false
      },
      { threshold: visibleShare },
    )

    function handleKey(event: KeyboardEvent) {
      if (!isOnScreen || isBusyElsewhere(event)) {
        return
      }

      if (handlerRef.current(event)) {
        event.preventDefault()
      }
    }

    observer.observe(frame)
    window.addEventListener('keydown', handleKey)

    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', handleKey)
    }
  }, [frameRef])
}

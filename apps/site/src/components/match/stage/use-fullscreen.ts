import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// where the browser can't fullscreen an element, as Safari on an iPhone can't, it is laid over the page instead
export function useFullscreen(elementRef: RefObject<HTMLElement | null>) {
  const [isNative, setIsNative] = useState(false)
  const [isOverlay, setIsOverlay] = useState(false)

  // the browser also leaves fullscreen on its own, on Escape
  useEffect(() => {
    const read = () =>
      setIsNative(document.fullscreenElement !== null && document.fullscreenElement === elementRef.current)

    document.addEventListener('fullscreenchange', read)

    return () => document.removeEventListener('fullscreenchange', read)
  }, [elementRef])

  useEffect(() => {
    if (!isOverlay) {
      return
    }

    const previous = document.body.style.overflow

    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previous
    }
  }, [isOverlay])

  function enter() {
    const element = elementRef.current

    if (!element) {
      return
    }

    if (typeof element.requestFullscreen !== 'function') {
      return setIsOverlay(true)
    }

    element.requestFullscreen().catch(() => setIsOverlay(true))
  }

  function exit() {
    if (isOverlay) {
      return setIsOverlay(false)
    }

    if (!document.fullscreenElement) {
      return
    }

    // a refused exit stays in fullscreen, which the fullscreenchange listener already shows
    document.exitFullscreen().catch(() => undefined)
  }

  const isOn = isNative || isOverlay

  return { isOn, isOverlay, exit, toggle: () => (isOn ? exit() : enter()) }
}

export type Fullscreen = ReturnType<typeof useFullscreen>

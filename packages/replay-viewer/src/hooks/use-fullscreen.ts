import type { RefObject } from 'react'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const neverChanges = () => () => undefined
const isFullscreenEnabled = () => document.fullscreenEnabled === true
const isOffServer = () => false

export type Fullscreen = { isFullscreen: boolean; isSupported: boolean; toggle: () => void }

// the viewer on the whole screen. an iPhone has no fullscreen for anything but video, so there the button is left out
export function useFullscreen(rootRef: RefObject<HTMLElement | null>): Fullscreen {
  const [isFullscreen, setFullscreen] = useState(false)
  const isSupported = useSyncExternalStore(neverChanges, isFullscreenEnabled, isOffServer)

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current)

    document.addEventListener('fullscreenchange', onChange)

    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [rootRef])

  const toggle = useCallback(() => {
    // a refused request leaves the viewer where it was, which says enough
    const ignore = () => undefined

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(ignore)

      return
    }

    rootRef.current?.requestFullscreen().catch(ignore)
  }, [rootRef])

  return { isFullscreen, isSupported, toggle }
}

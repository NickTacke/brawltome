import type { RefObject } from 'react'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const neverChanges = () => () => undefined
const isFullscreenEnabled = () => document.fullscreenEnabled === true
const isSupportedOnServer = () => false

export type Fullscreen = { isFullscreen: boolean; isSupported: boolean; toggle: () => void }

// the viewer on the whole screen. an iPhone has no fullscreen for anything but video, so there the button is left out
export function useFullscreen(rootRef: RefObject<HTMLElement | null>): Fullscreen {
  const [isFullscreen, setFullscreen] = useState(false)
  const isSupported = useSyncExternalStore(neverChanges, isFullscreenEnabled, isSupportedOnServer)

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current)

    document.addEventListener('fullscreenchange', onChange)

    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [rootRef])

  const toggle = useCallback(() => {
    // a refused request leaves the viewer where it was, which says enough
    const ignore = () => undefined
    const root = rootRef.current

    if (!root || !isFullscreenEnabled()) {
      return
    }

    // the host page's own fullscreen is left alone
    if (document.fullscreenElement === root) {
      document.exitFullscreen().catch(ignore)

      return
    }

    root.requestFullscreen().catch(ignore)
  }, [rootRef])

  return { isFullscreen, isSupported, toggle }
}

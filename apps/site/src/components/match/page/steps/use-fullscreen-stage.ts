import type { RefObject } from 'react'
import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange)

  return () => document.removeEventListener('fullscreenchange', onChange)
}

const nothingOnServer = () => null

// what of the stage fills the screen, null while the page is there. nothing outside it shows meanwhile
export function useFullscreenStage(stageRef: RefObject<HTMLElement | null>): Element | null {
  const readStage = () => {
    const shown = document.fullscreenElement

    return stageRef.current?.contains(shown) ? shown : null
  }

  return useSyncExternalStore(subscribe, readStage, nothingOnServer)
}

// brings the page back first, for what is about to happen on it
export function leaveFullscreen(then: () => void): void {
  if (!document.fullscreenElement) {
    then()

    return
  }

  document.exitFullscreen().then(then, then)
}

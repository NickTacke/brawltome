import { useSyncExternalStore } from 'react'

export const lanesFoldStorageKey = 'brawltome-replay-lanes'

// storage can be blocked or missing, as in a private window; the choice then lasts until the page reloads
let isFoldedWithoutStorage = false

const foldListeners = new Set<() => void>()

function readIsFolded(): boolean {
  try {
    return window.localStorage.getItem(lanesFoldStorageKey) === 'folded'
  } catch {
    return isFoldedWithoutStorage
  }
}

function storeIsFolded(isFolded: boolean) {
  try {
    if (isFolded) {
      window.localStorage.setItem(lanesFoldStorageKey, 'folded')
    } else {
      window.localStorage.removeItem(lanesFoldStorageKey)
    }
  } catch {
    isFoldedWithoutStorage = isFolded
  }

  for (const listener of foldListeners) {
    listener()
  }
}

function subscribeToFold(listener: () => void): () => void {
  foldListeners.add(listener)

  return () => foldListeners.delete(listener)
}

function serverIsFolded(): boolean {
  return false
}

/**
 * Whether the viewer folded the lanes down to a thin bar, as they last left them on any match. The server can't
 * know, so the page first comes unfolded and folds them as soon as it runs.
 */
export function useLanesFold() {
  const isFolded = useSyncExternalStore(subscribeToFold, readIsFolded, serverIsFolded)

  function toggle() {
    storeIsFolded(!isFolded)
  }

  return { isFolded, toggle }
}

export type LanesFold = ReturnType<typeof useLanesFold>

import { useSyncExternalStore } from 'react'
import type { Measure } from './movement'

const storageKey = 'brawltome-match-movement'

// storage can be blocked or full, as in a private window; the choice then lasts until a reload
let pickedWithoutStorage: Measure | null = null

const listeners = new Set<() => void>()

function readPicked(): Measure | null {
  if (pickedWithoutStorage) {
    return pickedWithoutStorage
  }

  try {
    const stored = window.localStorage.getItem(storageKey)

    return stored === 'total' || stored === 'rate' ? stored : null
  } catch {
    return null
  }
}

function storePicked(measure: Measure) {
  try {
    window.localStorage.setItem(storageKey, measure)
    pickedWithoutStorage = null
  } catch {
    pickedWithoutStorage = measure
  }

  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // a pick in another tab
  window.addEventListener('storage', listener)

  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

// counts, or how often a minute. what a visitor picks stays picked in every match. until they pick, a match
// shows the number that is fair to compare in it: counts when everybody played about as long
export function useMoveMeasure(isEven: boolean) {
  const picked = useSyncExternalStore(subscribe, readPicked, () => null)
  const measure: Measure = picked ?? (isEven ? 'total' : 'rate')

  return { measure, pick: storePicked }
}

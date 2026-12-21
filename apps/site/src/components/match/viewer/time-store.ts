import { useSyncExternalStore } from 'react'

// the match time the viewer shows, kept out of React state so only what reads it draws again each frame
export type TimeStore = {
  get: () => number
  set: (timeMs: number) => void
  subscribe: (listener: () => void) => () => void
}

export function createTimeStore(): TimeStore {
  let timeMs = 0
  const listeners = new Set<() => void>()

  return {
    get: () => timeMs,
    set: (next) => {
      timeMs = next

      for (const listener of listeners) {
        listener()
      }
    },
    subscribe: (listener) => {
      listeners.add(listener)

      return () => listeners.delete(listener)
    },
  }
}

export function useStoreTime(store: TimeStore): number {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

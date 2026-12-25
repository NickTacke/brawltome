import { useSyncExternalStore } from 'react'

// a value kept out of React state, so only what reads it draws again when it changes
export type Store<Value> = {
  get: () => Value
  set: (value: Value) => void
  subscribe: (listener: () => void) => () => void
}

// the match time the viewer shows, which changes every frame
export type TimeStore = Store<number>

export function createStore<Value>(initial: Value): Store<Value> {
  let value = initial
  const listeners = new Set<() => void>()

  return {
    get: () => value,
    set: (next) => {
      value = next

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

export const createTimeStore = (): TimeStore => createStore(0)

export function useStoreValue<Value>(store: Store<Value>): Value {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

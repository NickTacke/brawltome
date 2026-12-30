import { invoke } from '@tauri-apps/api/core'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { listen } from '@tauri-apps/api/event'

// null when the app refused; the app logs a refused setting change itself, as console.warn reaches no log in
// release builds
export async function ask<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    return await invoke<T>(command, args)
  } catch (error: unknown) {
    console.warn(`${command}:`, error)

    return null
  }
}

// listens first and asks second, so a value sent in between is never overwritten by an older one
export function follow<T>(event: string, command: string, show: (value: T) => void): () => void {
  let isDisposed = false
  let hasLiveEvent = false
  let unlisten: UnlistenFn | null = null

  const start = async () => {
    unlisten = await listen<T>(event, ({ payload }) => {
      hasLiveEvent = true
      show(payload)
    })

    if (isDisposed) {
      unlisten()

      return
    }

    const current = await invoke<T>(command)

    if (isDisposed || hasLiveEvent) {
      return
    }

    show(current)
  }

  start().catch((error: unknown) => console.warn(`follow ${event}:`, error))

  return () => {
    isDisposed = true
    unlisten?.()
  }
}

import type { SoundSettings } from '@brawltome/match-sound'
import { useSyncExternalStore } from 'react'

// kept for the next visit, for every match on the page's site
const STORAGE_KEY = 'btv-sound'

export const quiet: SoundSettings = { isOn: false, hasMusic: true, volume: 0.7 }

function isSettings(value: unknown): value is SoundSettings {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isOn' in value &&
    typeof value.isOn === 'boolean' &&
    'hasMusic' in value &&
    typeof value.hasMusic === 'boolean' &&
    'volume' in value &&
    typeof value.volume === 'number'
  )
}

function readKept(): SoundSettings {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')

    return isSettings(kept) ? kept : quiet
  } catch {
    return quiet
  }
}

let current: SoundSettings | undefined
const listeners = new Set<() => void>()

function currentSettings(): SoundSettings {
  current ??= readKept()

  return current
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

// keepSoundSettings changes the sound of every viewer on the page and remembers it
export function keepSoundSettings(settings: SoundSettings): void {
  current = settings

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // a browser that keeps nothing still plays the sound
  }

  for (const listener of listeners) {
    listener()
  }
}

// useSoundSettings gives what the visitor chose, quiet on a server and on a first visit
export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(subscribe, currentSettings, () => quiet)
}

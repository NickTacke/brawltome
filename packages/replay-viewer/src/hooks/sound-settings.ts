import type { SoundSettings } from '@brawltome/match-sound'
import { useSyncExternalStore } from 'react'

// kept for the next visit, for every match on the page's site
const STORAGE_KEY = 'btv-sound'

export const defaultSound: SoundSettings = { isOn: true, hasMusic: true, volume: 0.7 }

// dragging the volume to nothing mutes it at almost nothing, and unmuting has to be heard
const LOWEST_UNMUTED = 0.2

// where the volume's slider stands, at nothing while it is muted
export function percentOf({ isOn, volume }: SoundSettings): number {
  return isOn ? Math.round(volume * 100) : 0
}

export function atPercent(settings: SoundSettings, percent: number): SoundSettings {
  return percent === 0 ? { ...settings, isOn: false } : { ...settings, isOn: true, volume: percent / 100 }
}

export function muteToggled(settings: SoundSettings): SoundSettings {
  return settings.isOn
    ? { ...settings, isOn: false }
    : { ...settings, isOn: true, volume: Math.max(settings.volume, LOWEST_UNMUTED) }
}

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

    return isSettings(kept) ? kept : defaultSound
  } catch {
    return defaultSound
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

// useSoundSettings gives what the visitor chose, or the default on a server and on a first visit
export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(subscribe, currentSettings, () => defaultSound)
}

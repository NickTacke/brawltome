import { useSyncExternalStore } from 'react'

const minutesPerHour = 60
const clockCheckMs = 60_000

function subscribeToClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, clockCheckMs)

  return () => clearInterval(timer)
}

function readOffsetHours(): number {
  return Math.round(-new Date().getTimezoneOffset() / minutesPerHour)
}

function readCurrentHour(): number | null {
  return new Date().getHours()
}

// the server can't know the visitor's clock, so the hours start in utc and move once the page is awake
export function useLocalHour(): { offsetHours: number; currentHour: number | null } {
  const offsetHours = useSyncExternalStore(subscribeToClock, readOffsetHours, () => 0)
  const currentHour = useSyncExternalStore(subscribeToClock, readCurrentHour, () => null)

  return { offsetHours, currentHour }
}

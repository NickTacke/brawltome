import { useSyncExternalStore } from 'react'
import type { RankedRegion } from './regions'
import { likelyRegion } from './visitor-region'

const minutesPerHour = 60
const clockCheckMs = 60_000

type LocalHour = {
  offsetHours: number
  currentHour: number | null
  isTwelveHourClock: boolean
  region: RankedRegion | null
}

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

function readIsTwelveHourClock(): boolean {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
}

function readRegion(): RankedRegion | null {
  return likelyRegion(new Intl.DateTimeFormat().resolvedOptions().timeZone)
}

// the server can't know the visitor's clock, so the hours start in utc and move once the page is awake
export function useLocalHour(): LocalHour {
  const offsetHours = useSyncExternalStore(subscribeToClock, readOffsetHours, () => 0)
  const currentHour = useSyncExternalStore(subscribeToClock, readCurrentHour, () => null)
  const isTwelveHourClock = useSyncExternalStore(subscribeToClock, readIsTwelveHourClock, () => false)
  const region = useSyncExternalStore(subscribeToClock, readRegion, () => null)

  return { offsetHours, currentHour, isTwelveHourClock, region }
}

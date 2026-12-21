import { useSyncExternalStore } from 'react'
import { localHour, offsetHoursOf } from './busiest-hours'
import type { RankedRegion } from './stats-regions'
import { likelyRegion } from './visitor-region'

const clockCheckMs = 60_000

type LocalHour = {
  offsetHours: number
  currentHour: number | null
  isTwelveHourClock: boolean
  region: RankedRegion
}

function subscribeToClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, clockCheckMs)

  return () => clearInterval(timer)
}

function readOffsetHours(): number {
  return offsetHoursOf(new Date().getTimezoneOffset())
}

function readCurrentHour(): number | null {
  return localHour(new Date().getUTCHours(), readOffsetHours())
}

function readIsTwelveHourClock(): boolean {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
}

function readRegion(): RankedRegion {
  return likelyRegion(new Intl.DateTimeFormat().resolvedOptions().timeZone)
}

// the server can't know the visitor's clock, so there is no current hour until the page is awake
export function useLocalHour(): LocalHour {
  const offsetHours = useSyncExternalStore(subscribeToClock, readOffsetHours, () => 0)
  const currentHour = useSyncExternalStore(subscribeToClock, readCurrentHour, () => null)
  const isTwelveHourClock = useSyncExternalStore(subscribeToClock, readIsTwelveHourClock, () => false)
  const region = useSyncExternalStore(subscribeToClock, readRegion, () => 'EU' as const)

  return { offsetHours, currentHour, isTwelveHourClock, region }
}

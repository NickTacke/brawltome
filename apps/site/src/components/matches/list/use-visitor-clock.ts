import { useSyncExternalStore } from 'react'
import { readIsTwelveHourClock } from '../../twelve-hour-clock'

export type VisitorClock = {
  offsetMinutes: number
  // null until the page is awake
  isTwelveHour: boolean | null
}

function subscribeToNothing(): () => void {
  return () => undefined
}

function readOffsetMinutes(): number {
  return new Date().getTimezoneOffset()
}

// the server can't know the visitor's clock, so until the page is awake days are told by the server's, which is UTC
export function useVisitorClock(): VisitorClock {
  const offsetMinutes = useSyncExternalStore(subscribeToNothing, readOffsetMinutes, () => 0)
  const isTwelveHour = useSyncExternalStore(subscribeToNothing, readIsTwelveHourClock, () => null)

  return { offsetMinutes, isTwelveHour }
}

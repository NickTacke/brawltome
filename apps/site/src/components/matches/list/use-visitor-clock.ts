import { useSyncExternalStore } from 'react'
import { readIsTwelveHourClock } from '../../twelve-hour-clock'
import type { OffsetMinutesAt } from './session-label'

export type VisitorClock = {
  offsetMinutesAt: OffsetMinutesAt
  // null until the page is awake
  isTwelveHour: boolean | null
}

const serverClock: VisitorClock = { offsetMinutesAt: () => 0, isTwelveHour: null }

function subscribeToNothing(): () => void {
  return () => undefined
}

// the server can't know the visitor's clock, so until the page is awake days are told by the server's, which is UTC
export function useVisitorClock(): VisitorClock {
  const isAwake = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  )

  if (!isAwake) {
    return serverClock
  }

  return { offsetMinutesAt: (at) => at.getTimezoneOffset(), isTwelveHour: readIsTwelveHourClock() }
}

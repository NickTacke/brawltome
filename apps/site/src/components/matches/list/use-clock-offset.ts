import { useSyncExternalStore } from 'react'

function subscribeToNothing(): () => void {
  return () => undefined
}

function readOffsetMinutes(): number {
  return new Date().getTimezoneOffset()
}

// the server can't know the visitor's clock, so until the page is awake it is the server's, which is UTC
export function useClockOffset(): number {
  return useSyncExternalStore(subscribeToNothing, readOffsetMinutes, () => 0)
}

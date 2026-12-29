import { useSyncExternalStore } from 'react'

function neverChanges(): () => void {
  return () => {}
}

// the server can't tell, so it answers for the visitors the app is for
export function useIsOnWindows(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => navigator.userAgent.includes('Windows'),
    () => true,
  )
}

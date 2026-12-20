import { useCallback, useSyncExternalStore } from 'react'
import { secondsUntil } from '@/lib/player-refresh-status'

/** Whole seconds left until `targetAt`, ticking once a second; null while there is no target. */
export function useCountdown(targetAt: number | null): number | null {
  const subscribe = useCallback(
    (onTick: () => void) => {
      if (targetAt === null) {
        return () => {}
      }

      const intervalId = setInterval(onTick, 1_000)

      return () => clearInterval(intervalId)
    },
    [targetAt],
  )

  const readSecondsLeft = useCallback(() => (targetAt === null ? null : secondsUntil(targetAt, Date.now())), [targetAt])

  return useSyncExternalStore(subscribe, readSecondsLeft, readSecondsLeft)
}

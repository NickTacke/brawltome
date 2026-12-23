import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

// the worker usually checks steam within seconds; past a minute a reload is fine
const pendingCheckEveryMs = 3_000
const longestPendingCheckMs = 60_000

export function useReloadWhilePending(isPending: boolean) {
  const router = useRouter()

  useEffect(() => {
    if (!isPending) {
      return
    }

    const startedAt = Date.now()

    const timer = setInterval(() => {
      if (Date.now() - startedAt > longestPendingCheckMs) {
        clearInterval(timer)

        return
      }

      void router.invalidate()
    }, pendingCheckEveryMs)

    return () => clearInterval(timer)
  }, [isPending, router])
}

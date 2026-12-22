import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

const refreshEveryMs = 3000

// while an upload is being read, the page checks on it again on its own
export function useRefreshWhileReading(isReading: boolean) {
  const router = useRouter()

  useEffect(() => {
    if (!isReading) {
      return
    }

    const timer = setInterval(() => void router.invalidate(), refreshEveryMs)

    return () => clearInterval(timer)
  }, [isReading, router])
}

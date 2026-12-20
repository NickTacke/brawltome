import { useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

// a fast filter change shouldn't flash a skeleton, so it only counts as slow after a moment
export function useSlowNavigation(delayMs = 150): boolean {
  const isPending = useRouterState({ select: (state) => state.status === 'pending' })
  const [isSlow, setIsSlow] = useState(false)

  // a navigation that finished starts its wait over at the next one
  if (!isPending && isSlow) {
    setIsSlow(false)
  }

  useEffect(() => {
    if (!isPending) {
      return
    }

    const timer = setTimeout(() => setIsSlow(true), delayMs)

    return () => clearTimeout(timer)
  }, [isPending, delayMs])

  return isPending && isSlow
}

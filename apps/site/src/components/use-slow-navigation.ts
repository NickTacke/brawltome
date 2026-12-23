import type { RouterState } from '@tanstack/react-router'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

// a page that is being left keeps what it shows until the next one is there
function isLoadingSamePage({ status, location, resolvedLocation }: RouterState): boolean {
  return status === 'pending' && location.pathname === resolvedLocation?.pathname
}

// a fast filter change shouldn't flash a skeleton, so it only counts as slow after a moment
export function useSlowNavigation(delayMs = 150): boolean {
  const isPending = useRouterState({ select: isLoadingSamePage })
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

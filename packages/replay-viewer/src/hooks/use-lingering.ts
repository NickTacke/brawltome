import { useEffect, useState } from 'react'

export type Lingering = { isMounted: boolean; isLeaving: boolean }

// useLingering keeps something mounted a moment after it is no longer shown, so it can fade out
export function useLingering(isShown: boolean, leaveMs: number): Lingering {
  const [isMounted, setMounted] = useState(isShown)

  if (isShown && !isMounted) {
    setMounted(true)
  }

  useEffect(() => {
    if (isShown) {
      return
    }

    const timer = setTimeout(() => setMounted(false), leaveMs)

    return () => clearTimeout(timer)
  }, [isShown, leaveMs])

  return { isMounted: isShown || isMounted, isLeaving: !isShown }
}

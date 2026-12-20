import { useEffect, useState } from 'react'

export function useHeldFor(isOn: boolean, delayMs: number): boolean {
  const [isHeld, setIsHeld] = useState(false)

  // so the wait starts over the next time it holds
  if (!isOn && isHeld) {
    setIsHeld(false)
  }

  useEffect(() => {
    if (!isOn) {
      return
    }

    const timer = setTimeout(() => setIsHeld(true), delayMs)

    return () => clearTimeout(timer)
  }, [isOn, delayMs])

  return isOn && isHeld
}

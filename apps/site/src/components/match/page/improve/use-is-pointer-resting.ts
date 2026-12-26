import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

const restMs = 1800

// whether the pointer has been still over the element for a while, or is somewhere else
export function useIsPointerResting(ref: RefObject<HTMLElement | null>): boolean {
  const [isResting, setIsResting] = useState(true)

  useEffect(() => {
    const element = ref.current
    let timer: ReturnType<typeof setTimeout> | undefined

    const rest = () => {
      clearTimeout(timer)
      setIsResting(true)
    }

    const wake = () => {
      clearTimeout(timer)
      setIsResting(false)
      timer = setTimeout(rest, restMs)
    }

    element?.addEventListener('pointermove', wake)
    element?.addEventListener('pointerleave', rest)

    return () => {
      clearTimeout(timer)
      element?.removeEventListener('pointermove', wake)
      element?.removeEventListener('pointerleave', rest)
    }
  }, [ref])

  return isResting
}

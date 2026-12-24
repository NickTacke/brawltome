import { useEffect, useRef } from 'react'

// a finger can't leave what it tapped, so its next tap somewhere else counts as leaving
export function usePressOutside(isWaiting: boolean, onPress: () => void) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    function closeIfOutside({ target }: globalThis.PointerEvent) {
      if (target instanceof Node && !element.current?.contains(target)) {
        onPress()
      }
    }

    // a scroll starts with a finger down too, but never ends in one going up
    document.addEventListener('pointerup', closeIfOutside)

    return () => document.removeEventListener('pointerup', closeIfOutside)
  }, [isWaiting, onPress])

  return element
}

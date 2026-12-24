import { useEffect, useRef } from 'react'

const restMs = 150

// tells what the mouse rests on, so crossing a list on the way to a row changes nothing. leaving counts at once
export function useRestingPoint(onPoint: (id: string | null) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return (id: string | null) => {
    clearTimeout(timer.current)

    if (id === null) {
      onPoint(null)
    } else {
      timer.current = setTimeout(() => onPoint(id), restMs)
    }
  }
}

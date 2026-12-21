import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'

// the value of the latest render, for a listener that is set up once
export function useLatest<Value>(value: Value): RefObject<Value> {
  const ref = useRef(value)

  useEffect(() => {
    ref.current = value
  }, [value])

  return ref
}

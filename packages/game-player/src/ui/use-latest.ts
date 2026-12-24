import { useEffect, useLayoutEffect, useRef } from 'react'

// a server render has no layout effects
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// useLatest keeps a ref on the latest value, for a player that outlives the render that made it
export function useLatest<Value>(value: Value): { readonly current: Value } {
  const ref = useRef(value)

  useIsomorphicLayoutEffect(() => {
    ref.current = value
  })

  return ref
}

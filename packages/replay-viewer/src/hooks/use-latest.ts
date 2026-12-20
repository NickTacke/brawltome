import { useEffect, useLayoutEffect, useRef } from 'react'

// a server render has no layout effects
export const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// useLatest keeps a ref on the latest value, for callbacks that outlive the render that made them
export function useLatest<Value>(value: Value): { readonly current: Value } {
  const ref = useRef(value)

  useIsomorphicLayoutEffect(() => {
    ref.current = value
  })

  return ref
}

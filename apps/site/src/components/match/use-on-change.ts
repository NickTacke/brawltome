import { useEffect, useRef } from 'react'

const notSeen = Symbol('not seen')

/**
 * Runs an action after the first render and after each render where the value changed, not on renders that only
 * changed what the action reads. Compare with `Object.is`, so pass a primitive or an object that is new only when it
 * means a change.
 */
export function useOnChange<Value>(value: Value, action: (value: Value) => void) {
  const seen = useRef<Value | typeof notSeen>(notSeen)

  useEffect(() => {
    if (Object.is(seen.current, value)) {
      return
    }

    seen.current = value
    action(value)
  }, [value, action])
}

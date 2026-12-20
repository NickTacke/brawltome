import { useEffect, useRef } from 'react'

const notSeen = Symbol('not seen')

// runs when value changes, not when only what the action reads changes; compared with Object.is, so pass a primitive
// or an object that is new only on a real change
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

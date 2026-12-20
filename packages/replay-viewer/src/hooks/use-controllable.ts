import { useCallback, useState } from 'react'
import { useLatest } from './use-latest'

// a value the parent may own (value given) or leave to the component (value undefined). either way a change is
// reported through onChange; a controlled value only moves when the parent passes the new one back
export function useControllable<Value>(
  value: Value | undefined,
  defaultValue: Value,
  onChange: ((next: Value) => void) | undefined,
): [Value, (next: Value) => void] {
  const [own, setOwn] = useState(defaultValue)
  const isControlled = value !== undefined
  const current = isControlled ? value : own
  const onChangeRef = useLatest(onChange)

  const set = useCallback(
    (next: Value) => {
      if (!isControlled) {
        setOwn(next)
      }

      onChangeRef.current?.(next)
    },
    [isControlled, onChangeRef],
  )

  return [current, set]
}

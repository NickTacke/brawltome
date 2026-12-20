import { useCallback, useState } from 'react'
import { useLatest } from './use-latest'

// a value the parent may own (value given) or leave to the component (value undefined). either way a change is
// reported through onChange; a controlled value only moves when the parent passes the new one back. a value left to
// the component goes back to its default when resetKey changes
export function useControllable<Value>(
  value: Value | undefined,
  defaultValue: Value,
  onChange: ((next: Value) => void) | undefined,
  resetKey?: unknown,
): [Value, (next: Value) => void] {
  const [own, setOwn] = useState({ value: defaultValue, key: resetKey })
  const isControlled = value !== undefined
  const onChangeRef = useLatest(onChange)

  // adjusting state while rendering, as React suggests for state that follows a prop
  if (own.key !== resetKey) {
    setOwn({ value: defaultValue, key: resetKey })
  }

  const ownValue = own.key === resetKey ? own.value : defaultValue
  const current = isControlled ? value : ownValue

  const set = useCallback(
    (next: Value) => {
      if (!isControlled) {
        setOwn({ value: next, key: resetKey })
      }

      onChangeRef.current?.(next)
    },
    [isControlled, onChangeRef, resetKey],
  )

  return [current, set]
}

import type { Dispatch, SetStateAction } from 'react'
import { createContext, useContext, useLayoutEffect, useState } from 'react'
import type { PartMemory } from './page-memory'

// null outside a part that is remembered, such as the matches on a player's page
export const PartMemoryContext = createContext<PartMemory | null>(null)

// state that is still there when the visitor comes back. a name belongs to one caller, so what is under it has that
// caller's type
export function useKeptState<Value>(name: string, initial: () => Value): [Value, Dispatch<SetStateAction<Value>>] {
  const memory = useContext(PartMemoryContext)

  const [value, setValue] = useState<Value>(() => (memory?.has(name) ? (memory.get(name) as Value) : initial()))

  useLayoutEffect(() => {
    memory?.set(name, value)
  }, [memory, name, value])

  return [value, setValue]
}

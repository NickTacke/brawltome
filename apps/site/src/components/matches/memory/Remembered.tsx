import { useRouterState } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useLayoutEffect, useState } from 'react'
import { memoryOf, remember } from './page-memory'
import { PartMemoryContext } from './use-kept-state'

type RememberedProps = {
  // tells the parts of the page apart, and its lists from each other
  part: string
  children: ReactNode
}

// back from a match its part of the page is as it was left, from the first frame on, so the router finds the visitor's
// place in it. reached in any other way it starts anew
export function Remembered({ part, children }: RememberedProps) {
  // null on the way to another page, whose step says nothing about this one
  const step = useRouterState({
    select: ({ location }) => (location.pathname === '/matches' ? (location.state.__TSR_key ?? null) : null),
  })

  const [memory] = useState(() => memoryOf(step, part))

  useLayoutEffect(() => {
    if (step !== null) {
      remember(step, part, memory)
    }
  }, [step, part, memory])

  return <PartMemoryContext value={memory}>{children}</PartMemoryContext>
}

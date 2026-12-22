import { useState } from 'react'
import type { ListMatch } from '../matches-model'

// whether a sitting shows all of its matches, the newest first. when Show more brings older ones into it, it opens, to
// show the visitor what they asked for. the list reading on by itself leaves it as it is
export function useFold(matches: ListMatch[], showMoreCount: number): { isOpen: boolean; toggle: () => void } {
  const oldestId = matches.at(-1)?.id
  const [isOpen, setIsOpen] = useState(false)
  const [last, setLast] = useState({ oldestId, showMoreCount })

  if (oldestId !== last.oldestId || showMoreCount !== last.showMoreCount) {
    const wasAskedFor = showMoreCount !== last.showMoreCount
    const hasOlder = oldestId !== last.oldestId && matches.some((match) => match.id === last.oldestId)

    setLast({ oldestId, showMoreCount })
    setIsOpen(isOpen || (wasAskedFor && hasOlder))
  }

  return { isOpen, toggle: () => setIsOpen(!isOpen) }
}

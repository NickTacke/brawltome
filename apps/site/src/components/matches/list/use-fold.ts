import { useState } from 'react'
import type { ListMatch } from '../matches-model'

// whether a sitting shows all of its matches, the newest first. older ones only join it through Show more, and opening
// it then shows the visitor what they asked for
export function useFold(matches: ListMatch[]): { isOpen: boolean; toggle: () => void } {
  const oldestId = matches.at(-1)?.id
  const [isOpen, setIsOpen] = useState(false)
  const [lastOldestId, setLastOldestId] = useState(oldestId)

  if (oldestId !== lastOldestId) {
    const hasOlder = matches.some((match) => match.id === lastOldestId)

    setLastOldestId(oldestId)
    setIsOpen(isOpen || hasOlder)
  }

  return { isOpen, toggle: () => setIsOpen(!isOpen) }
}

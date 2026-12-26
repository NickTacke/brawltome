import type { ListMatch } from '../matches-model'
import { useKeptState } from '../memory/use-kept-state'

export const foldedTo = 5
// the fold takes a line itself, so it has to put away a few
const leastFolded = 3

type Fold = { isLong: boolean; isOpen: boolean; toggle: () => void }

// whether a sitting is long enough to fold, and whether it shows all of its matches, the newest first. when Show more
// brings older ones into it, it opens, to show the visitor what they asked for. one that was shown whole and grows
// opens too, so no line goes away while it is read. the list reading on by itself leaves a long one as it is
export function useFold(id: string, matches: ListMatch[], showMoreCount: number): Fold {
  const oldestId = matches.at(-1)?.id
  const isLong = matches.length >= foldedTo + leastFolded
  const [isOpen, setIsOpen] = useKeptState(`${id} is open`, () => false)
  const [last, setLast] = useKeptState(`${id} last`, () => ({ oldestId, showMoreCount, isLong }))

  if (oldestId !== last.oldestId || showMoreCount !== last.showMoreCount || isLong !== last.isLong) {
    const wasAskedFor = showMoreCount !== last.showMoreCount
    const hasOlder = oldestId !== last.oldestId && matches.some((match) => match.id === last.oldestId)
    const hasOutgrown = isLong && !last.isLong

    setLast({ oldestId, showMoreCount, isLong })
    setIsOpen(isOpen || hasOutgrown || (wasAskedFor && hasOlder))
  }

  return { isLong, isOpen, toggle: () => setIsOpen(!isOpen) }
}

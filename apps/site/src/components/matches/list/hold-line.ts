import { flushSync } from 'react-dom'
import { holdPlace } from '../../match/page/player/hold-place'

function linesOf(list: HTMLElement | null): HTMLElement[] {
  return [...(list?.querySelectorAll<HTMLElement>('li[data-match]') ?? [])]
}

// the matches the visitor is looking at. none at the top of the page, where a new match is to be seen, not scrolled past
export function matchesInView(list: HTMLElement | null): string[] {
  if (window.scrollY === 0) {
    return []
  }

  return linesOf(list).flatMap((line) => {
    const { top, bottom } = line.getBoundingClientRect()
    const id = line.dataset.match

    return id && bottom > 0 && top < window.innerHeight ? [id] : []
  })
}

// changes the list while the first line in the window stays where it is. the browser's own scroll anchoring lets go
// where the window begins between two sessions, and not every browser has it
export function holdLine(list: HTMLElement | null, change: () => void): void {
  const line = linesOf(list).find((candidate) => candidate.getBoundingClientRect().bottom > 0)

  if (!line || window.scrollY === 0) {
    flushSync(change)

    return
  }

  let top = 0

  // a line that moved to another session is gone, and says nothing about the rest
  holdPlace(() => {
    top = line.isConnected ? line.getBoundingClientRect().top : top

    return top
  }, change)
}

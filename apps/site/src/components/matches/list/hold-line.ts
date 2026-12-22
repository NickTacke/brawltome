import { flushSync } from 'react-dom'
import { holdPlace } from '../../match/page/player/hold-place'

// changes the list while the first line in the window stays where it is. the browser's own scroll anchoring lets go
// where the window begins between two sessions, and not every browser has it
export function holdLine(list: HTMLElement | null, change: () => void): void {
  const lines = [...(list?.querySelectorAll('li') ?? [])]
  const line = lines.find((candidate) => candidate.getBoundingClientRect().bottom > 0)

  // at the top of the page a new match is to be seen, not scrolled past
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

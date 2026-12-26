import { flushSync } from 'react-dom'

// changes the page while what is measured stays where it is in the window
export function holdPlace(placeOf: () => number, change: () => void): void {
  const before = placeOf()

  flushSync(change)

  const movedBy = placeOf() - before

  if (movedBy !== 0) {
    window.scrollBy({ top: movedBy, behavior: 'instant' })
  }
}

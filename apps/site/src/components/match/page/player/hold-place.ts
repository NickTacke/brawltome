import { flushSync } from 'react-dom'

// changes the page while an element stays where it is in the window, for when what is over it opens or closes
export function holdPlace(element: HTMLElement, change: () => void): void {
  const topBefore = element.getBoundingClientRect().top

  flushSync(change)

  const movedBy = element.getBoundingClientRect().top - topBefore

  if (movedBy !== 0) {
    window.scrollBy({ top: movedBy, behavior: 'instant' })
  }
}

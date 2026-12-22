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

// scrolls back up to where the board begins, under the bar its lines stick to. lines that stick don't move with it
export function showStart(board: HTMLElement, lines: HTMLElement): void {
  const stuckTop = Number.parseFloat(getComputedStyle(lines).top)
  const start = board.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(board).paddingTop)

  if (start < stuckTop) {
    window.scrollBy({ top: start - stuckTop, behavior: 'instant' })
  }
}

// near the end of the board the lines no longer stick, they are pushed up by it and go where it goes
export function isPushedUp(lines: HTMLElement): boolean {
  const stuckTop = Number.parseFloat(getComputedStyle(lines).top)

  return lines.getBoundingClientRect().top < stuckTop - 1
}

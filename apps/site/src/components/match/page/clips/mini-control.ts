import type { Clip } from './clip'

// what the mini player shows: the clips of one mark, played one after the other
export type MiniShown = {
  clips: Clip[]
  mark: HTMLElement
  // where along the mark the pointer came in; null when the keyboard got there
  atX: number | null
}

// long enough that a pointer on its way somewhere else opens nothing
export const OPEN_AFTER_MS = 160
// the gap between two marks is crossed within this
export const CLOSE_AFTER_MS = 140

export type MiniControl = {
  enter: (shown: MiniShown) => void
  leave: () => void
  // closes at once, as for a press
  close: () => void
  // the page moved under the pointer. a mark reached by key keeps its picture and takes it along
  scrolled: () => void
}

// when the one mini player opens, moves on and goes. once open it follows the pointer to the next mark at once
export function createMiniControl(onChange: (shown: MiniShown | null) => void): MiniControl {
  let timer: ReturnType<typeof setTimeout> | undefined
  let isOpen = false
  let latest: MiniShown | null = null

  const show = (shown: MiniShown | null) => {
    isOpen = shown !== null
    onChange(shown)
  }

  const close = () => {
    clearTimeout(timer)
    latest = null

    if (isOpen) {
      show(null)
    }
  }

  return {
    enter: (shown) => {
      clearTimeout(timer)
      latest = shown

      if (isOpen) {
        show(shown)

        return
      }

      timer = setTimeout(() => show(shown), OPEN_AFTER_MS)
    },
    leave: () => {
      clearTimeout(timer)
      timer = setTimeout(close, CLOSE_AFTER_MS)
    },
    close,
    scrolled: () => {
      if (latest?.atX !== null) {
        close()
      } else if (isOpen) {
        show({ ...latest })
      }
    },
  }
}

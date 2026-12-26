import type { Clip } from './clip'

// where a mark stands, which says what plays its clips when it is pointed at: a film that floats by it, or on the rest
// of the page nothing
export type MarkPlace = 'float' | 'page'

// the mark that is pointed at, with the clips it stands for
export type Pointed = {
  clips: Clip[]
  mark: HTMLElement
  place: MarkPlace
  // the keyboard got there, not the pointer
  isByKey: boolean
}

// long enough that a pointer on its way somewhere else starts nothing. it waits as long from one mark to the next, or a
// pointer crossing a row of them would cut the picture for each
export const OPEN_AFTER_MS = 70
// the gap between two marks is crossed within this
export const CLOSE_AFTER_MS = 150

export type Pointing = {
  enter: (pointed: Pointed) => void
  leave: () => void
  // ends at once, as for a press
  close: () => void
  // the page moved under the pointer, so it is on something else now. a mark reached by key stays, and the mark
  // the pointer moves over next is entered again
  scrolled: () => void
}

// what is pointed at, for the one film that plays it
export function createPointing(onChange: (pointed: Pointed | null) => void): Pointing {
  let timer: ReturnType<typeof setTimeout> | undefined
  let isOpen = false
  let latest: Pointed | null = null
  let isLeaving = false

  const show = (pointed: Pointed | null) => {
    isOpen = pointed !== null
    onChange(pointed)
  }

  const close = () => {
    clearTimeout(timer)
    latest = null
    isLeaving = false

    if (isOpen) {
      show(null)
    }
  }

  return {
    enter: (pointed) => {
      // a pointer that moves on over the mark it is on says nothing new, and must not start its wait again
      if (latest?.mark === pointed.mark && !isLeaving) {
        return
      }

      clearTimeout(timer)
      isLeaving = false
      latest = pointed

      timer = setTimeout(() => show(pointed), OPEN_AFTER_MS)
    },
    leave: () => {
      clearTimeout(timer)
      isLeaving = true
      timer = setTimeout(close, CLOSE_AFTER_MS)
    },
    close,
    scrolled: () => {
      if (latest && !latest.isByKey) {
        close()
      }
    },
  }
}

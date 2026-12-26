import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { createContext, use, useMemo } from 'react'
import type { Clip } from './clip'
import type { MarkPlace, Pointing } from './pointing'

type ClipMarks = {
  control: Pointing
  // plays a mark's clips in the replay at the top of the page, from the one at index. mark is what was pressed, to come
  // back to
  play: (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => void
  // which of a mark's clips its film is at
  current: () => Clip | null
  // whether the press that is on is a finger's. the click itself can't tell: in safari it says mouse, or nothing
  isByFinger: () => boolean
}

// what a figure's marks need to stand for a clip; null on a page without a replay
export const ClipMarksContext = createContext<ClipMarks | null>(null)

// where the marks under it stand
export const MarkPlaceContext = createContext<MarkPlace>('page')

type ClipMarkProps = {
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void
  onPointerMove?: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void
  onFocus?: (event: FocusEvent<HTMLElement>) => void
  onBlur?: () => void
  onClick?: (event: MouseEvent<HTMLElement>) => void
  disabled?: boolean
}

const noMark: ClipMarkProps = {}
// on a page without a replay a mark is still read, and can't be pressed
const noReplay: ClipMarkProps = { disabled: true }

// the clips a mark belongs with, so the replay can step on to the others, and which of them the mark is
export type ClipSet = { clips: Clip[]; index: number }

type Marked = { clips: Clip[]; set: ClipSet | undefined; place: MarkPlace }

function isTouch({ pointerType }: PointerEvent<HTMLElement>): boolean {
  return pointerType === 'touch'
}

// what pointing at a mark does: a finger has no hover, and its tap says what it wants
function pointPropsOf({ control }: ClipMarks, { clips, place }: Marked): ClipMarkProps {
  // a mark with nothing to play it opens nothing
  if (place === 'page') {
    return noMark
  }

  const enter = (event: PointerEvent<HTMLElement>) => {
    if (!isTouch(event)) {
      control.enter({ clips, mark: event.currentTarget, place, isByKey: false })
    }
  }

  return {
    onPointerEnter: enter,
    // after the page scrolled under it the pointer is on a mark it never entered
    onPointerMove: enter,
    onPointerLeave: (event) => {
      if (!isTouch(event)) {
        control.leave()
      }
    },
    onFocus: (event) => {
      if (event.currentTarget.matches(':focus-visible')) {
        control.enter({ clips, mark: event.currentTarget, place, isByKey: true })
      }
    },
    onBlur: control.leave,
  }
}

function markPropsOf(marks: ClipMarks, marked: Marked): ClipMarkProps {
  const { control, play, current, isByFinger } = marks
  const { clips, set, place } = marked

  if (clips.length === 0) {
    return noMark
  }

  return {
    ...pointPropsOf(marks, marked),
    onClick: (event) => {
      // a press by key counts as a click too, without a click count
      const isByKey = event.detail === 0

      // a finger's tap plays it on the screen, as a pointer would have been shown it already
      if (place === 'screen' && !isByKey && isByFinger()) {
        control.enter({ clips, mark: event.currentTarget, place, isByKey: false }, 0)

        return
      }

      const shown = current()
      const seenIndex = shown ? clips.indexOf(shown) : 0
      const pressed = set ?? { clips, index: Math.max(seenIndex, 0) }

      control.close()
      play(pressed.clips, pressed.index, event.currentTarget, isByKey)
    },
  }
}

type MarkOf = (clips: Clip[], set?: ClipSet) => ClipMarkProps

// useClipMarks makes a button stand for one or more clips: pointing at it or focusing it plays them where its place
// has a film for them, a press plays the one being shown in the replay. a mark that is one of a set shows its own
// clip and plays it as part of the set
export function useClipMarks(ownPlace?: MarkPlace): MarkOf {
  const marks = use(ClipMarksContext)
  const around = use(MarkPlaceContext)
  const place = ownPlace ?? around

  return useMemo<MarkOf>(
    () => (clips, set) => (marks ? markPropsOf(marks, { clips, set, place }) : noReplay),
    [marks, place],
  )
}

const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

// the arrow keys walk the marks of a row, which is one stop for the tab key
export function walkMarks(event: KeyboardEvent<HTMLElement>): void {
  const step = steps[event.key]
  // with one of these the arrows are the browser's, as for going back a page
  const isShortcut = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey

  if (step === undefined || isShortcut) {
    return
  }

  const marks = [...event.currentTarget.querySelectorAll<Element>('button')]
  const focused = document.activeElement ? marks.indexOf(document.activeElement) : -1
  const next = marks[Math.min(Math.max(focused + step, 0), marks.length - 1)]

  event.preventDefault()

  if (next instanceof HTMLElement) {
    next.focus()
  }
}

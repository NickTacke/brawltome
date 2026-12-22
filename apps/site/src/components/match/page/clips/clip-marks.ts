import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { createContext, use, useMemo } from 'react'
import type { Clip } from './clip'
import type { MiniControl } from './mini-control'

type ClipMarks = {
  control: MiniControl
  // plays a mark's clips in the replay at the top of the page, from the one at index. mark is what was pressed, to come
  // back to
  play: (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => void
  // which of a mark's clips the mini player is at
  current: () => Clip | null
}

// what a figure's marks need to stand for a clip; null on a page without a replay
export const ClipMarksContext = createContext<ClipMarks | null>(null)

type ClipMarkProps = {
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave?: () => void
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

function markPropsOf({ control, play, current }: ClipMarks, clips: Clip[], set: ClipSet | undefined): ClipMarkProps {
  if (clips.length === 0) {
    return noMark
  }

  return {
    onPointerEnter: (event) => {
      // a finger has no hover, and its tap plays the clip
      if (event.pointerType !== 'touch') {
        control.enter({ clips, mark: event.currentTarget, atX: event.clientX })
      }
    },
    onPointerLeave: control.leave,
    onFocus: (event) => {
      if (event.currentTarget.matches(':focus-visible')) {
        control.enter({ clips, mark: event.currentTarget, atX: null })
      }
    },
    onBlur: control.leave,
    onClick: (event) => {
      const shown = current()
      const seenIndex = shown ? clips.indexOf(shown) : 0
      const pressed = set ?? { clips, index: Math.max(seenIndex, 0) }

      control.close()
      // a press by key counts as a click too, without a click count
      play(pressed.clips, pressed.index, event.currentTarget, event.detail === 0)
    },
  }
}

type MarkOf = (clips: Clip[], set?: ClipSet) => ClipMarkProps

// useClipMarks makes a button stand for one or more clips: pointing at it or focusing it opens the mini player, a
// press plays the one being shown in the replay. a mark that is one of a set shows its own clip and plays it as part
// of the set
export function useClipMarks(): MarkOf {
  const marks = use(ClipMarksContext)

  return useMemo<MarkOf>(() => (clips, set) => (marks ? markPropsOf(marks, clips, set) : noReplay), [marks])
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

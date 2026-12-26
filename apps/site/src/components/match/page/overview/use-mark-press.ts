import type { FocusEvent, MouseEvent, PointerEvent } from 'react'
import { use, useRef } from 'react'
import { ClipMarksContext } from '../clips/clip-marks'
import type { BoardPress } from './board-press'
import type { FilmCell } from './film-cell'
import { clipsOf } from './film-cell'
import type { Shown } from './film-control'
import type { FilmPart } from './films'

type MarkPressProps = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave: (event: PointerEvent<HTMLElement>) => void
  onFocus: (event: FocusEvent<HTMLElement>) => void
  onBlur: () => void
  onClick: (event: MouseEvent<HTMLElement>) => void
}

type PressedPart = { slot: number; part: FilmPart; cells: FilmCell[] }

// pointing at a part of the board or focusing it opens the film, and a press plays its moments in the replay. a finger
// has no hover, so its tap opens the film, as does any press where the film stands under the panel
export function useMarkPress({ slot, part, cells }: PressedPart, { control, floats }: BoardPress): MarkPressProps {
  const marks = use(ClipMarksContext)
  const pressedBy = useRef('mouse')
  const shownBy = (mark: HTMLElement, by: Shown['by']): Shown => ({ slot, ...part, mark, by })

  const playIn = (mark: HTMLElement, isByKey: boolean) => {
    const clips = clipsOf(cells)
    const asked = part.topic === 'stocks' ? cells[part.at]?.clip : null

    if (marks && clips.length > 0) {
      control.close()
      marks.play(clips, asked ? Math.max(clips.indexOf(asked), 0) : 0, mark, isByKey)
    }
  }

  return {
    onPointerDown: (event) => {
      pressedBy.current = event.pointerType
    },
    onPointerEnter: (event) => {
      if (floats && event.pointerType === 'mouse') {
        control.enter(shownBy(event.currentTarget, 'pointer'))
      }
    },
    onPointerLeave: (event) => {
      if (event.pointerType === 'mouse') {
        control.leave()
      }
    },
    onFocus: (event) => {
      if (floats && event.currentTarget.matches(':focus-visible')) {
        control.enter(shownBy(event.currentTarget, 'key'))
      }
    },
    onBlur: control.leave,
    onClick: (event) => {
      const isByKey = event.detail === 0
      const isTap = !isByKey && pressedBy.current !== 'mouse'

      if (floats && !isTap) {
        playIn(event.currentTarget, isByKey)

        return
      }

      control.toggle(shownBy(event.currentTarget, 'tap'))
    },
  }
}

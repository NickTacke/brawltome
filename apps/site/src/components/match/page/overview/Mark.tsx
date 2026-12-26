import type { CSSProperties, ReactNode } from 'react'
import { use } from 'react'
import { ClipMarksContext } from '../clips/clip-marks'
import type { BoardPress } from './board-press'
import { BoardPressContext } from './board-press'
import type { FilmCell } from './film-cell'
import { clipsOf } from './film-cell'
import type { FilmPart } from './films'
import { cellsOf } from './films'
import { spokenPart } from './spoken'
import { useMarkPress } from './use-mark-press'

type MarkProps = {
  slot: number
  part: FilmPart
  // what it is, said before what the film shows
  label: string
  className: string
  style?: CSSProperties
  children: ReactNode
}

type PressedMarkProps = MarkProps & { cells: FilmCell[]; press: BoardPress }

function PressedMark({ slot, part, label, className, style, children, cells, press }: PressedMarkProps) {
  const { shown } = press
  const isOpen = shown?.slot === slot && shown.topic === part.topic && shown.at === part.at
  const pressProps = useMarkPress({ slot, part, cells }, press)
  const hasReplay = use(ClipMarksContext) !== null
  // where the film opens by itself, a press is for the replay
  const canPress = !press.floats || (hasReplay && clipsOf(cells).length > 0)

  return (
    <button
      type="button"
      aria-label={spokenPart(label, cells)}
      aria-expanded={isOpen}
      data-open={isOpen}
      className={`${canPress ? 'cursor-pointer' : 'cursor-default'} focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
      style={style}
      {...pressProps}
    >
      {children}
    </button>
  )
}

// a part of the board that opens the film. one with nothing behind it, as a 0, is no button
export function Mark(props: MarkProps) {
  const press = use(BoardPressContext)
  const cells = cellsOf(press?.films.get(props.slot), props.part)

  if (!press || cells.length === 0) {
    return (
      <span className={props.className} style={props.style}>
        {props.children}
      </span>
    )
  }

  return <PressedMark {...props} cells={cells} press={press} />
}

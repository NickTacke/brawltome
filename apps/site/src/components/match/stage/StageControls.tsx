import type { ReactNode, RefObject } from 'react'
import type { StageControlsState } from './use-stage-controls'

// readable over any stage background
export const onStage = 'rounded-lg bg-ink/85 ring-1 ring-line/70 backdrop-blur-sm'

// the transport's w-[7.25rem] plus left-2 and the gap: where the lanes start along the bottom
export const transportCornerPx = { width: 132, height: 84 }

// keyboard focus in one part brings all controls back; the pointer passes through to the stage. px-6 is the page's
// gutter, as the stage runs to the edges
export const stageControlsGroup =
  'group/controls pointer-events-none absolute inset-0 z-20 phone:static phone:grid phone:grid-cols-[1fr_auto_auto] phone:items-center phone:gap-x-1 phone:px-6 phone:pt-1'

export const underStage =
  'phone:static phone:pointer-events-auto phone:opacity-100 phone:bg-transparent phone:ring-0 phone:backdrop-blur-none'

const shownByKeyboard =
  'group-has-[:focus-visible]/controls:pointer-events-auto group-has-[:focus-visible]/controls:opacity-100'

// or an open menu, like the camera's, would fade out while being read
const shownByMenu =
  'group-has-[[aria-expanded=true]]/controls:pointer-events-auto group-has-[[aria-expanded=true]]/controls:opacity-100'

// only keyboard focus brings them back, or the focus left by clicking play would keep them up
export function shownOnStage(isShown: boolean): string {
  const shown = isShown ? 'pointer-events-auto' : 'pointer-events-none opacity-0'

  return `transition duration-200 motion-reduce:transition-none ${shownByKeyboard} ${shownByMenu} ${shown}`
}

type TransportCornerProps = {
  isShown: boolean
  // while the lanes lie along the bottom
  isPartOfBar: boolean
  isFolded: boolean
  bar: StageControlsState['bar']
  children: ReactNode
}

const transportPlace =
  'absolute bottom-2 left-2 z-10 flex phone:col-start-1 phone:row-start-1 phone:w-auto phone:justify-start phone:py-1 phone:pl-0'

// w-[13rem] fits the longest clock or a review's time and stop count, so the bar never shifts
const transportSizes = {
  column: 'w-[7.25rem] justify-center py-2',
  row: 'w-[13rem] justify-start py-1.5 pl-2',
}

// never leaves the corner, so a step button stays under the pointer while the lanes move; folding reshapes the same
// element, so it keeps focus and still gets pointerleave
export function TransportCorner({ isShown, isPartOfBar, isFolded, bar, children }: TransportCornerProps) {
  const size = isFolded ? transportSizes.row : transportSizes.column

  return (
    <div
      {...bar}
      data-stage-transport
      className={`${transportPlace} ${size} ${isPartOfBar ? '' : onStage} ${shownOnStage(isShown)} ${underStage}`}
    >
      {children}
    </div>
  )
}

type LanesPanelProps = {
  panelRef?: RefObject<HTMLDivElement | null>
  isShown: boolean
  // top while the players stand where the panel usually lies
  edge: 'top' | 'bottom'
  isFolded: boolean
  bar: StageControlsState['bar']
  onHeld?: (isHeld: boolean) => void
  timeline: ReactNode
  // the speed and the fold button
  ends: ReactNode
}

// pl-[7.75rem] and pl-[13.5rem] leave room for the transport corner
const panelPlaces = {
  top: 'top-2 left-2 right-12 items-start py-2 pl-2.5',
  bottom: 'bottom-2 left-2 right-2 items-end py-2 pl-[7.75rem]',
  folded: 'bottom-2 left-2 right-2 items-center py-1.5 pl-[13.5rem]',
}

// on a phone phone:contents hands the lanes and ends to the grid rows under the stage
export function LanesPanel(props: LanesPanelProps) {
  const { panelRef, isShown, edge, isFolded, bar, onHeld } = props
  const place = isFolded ? panelPlaces.folded : panelPlaces[edge]

  function hold(isHeld: boolean) {
    if (isHeld) {
      bar.onPointerEnter()
    } else {
      bar.onPointerLeave()
    }

    onHeld?.(isHeld)
  }

  return (
    <div
      ref={panelRef}
      data-stage-controls
      data-folded={isFolded}
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      className={`absolute flex gap-3 pr-2.5 ${onStage} ${place} ${shownOnStage(isShown)} ${underStage} phone:contents`}
    >
      <div className="min-w-0 flex-1 phone:col-span-full phone:row-start-2 phone:pt-2 phone:pb-1">{props.timeline}</div>
      <div className="flex shrink-0 items-center gap-0.5">{props.ends}</div>
    </div>
  )
}

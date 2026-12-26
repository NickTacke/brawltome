import { useRef } from 'react'
import { useFocusRelease } from '../moments/use-focus-release'
import { DockControls } from './DockControls'
import { EdgeControls } from './EdgeControls'
import type { ReviewRun } from './ReviewControls'
import type { ControlsPlace } from './ways'

export type ReviewBarProps = Omit<ReviewRun, 'index'> & {
  index: number
  // what is being watched
  name: string
  // ends it where there is nothing to go back to
  onEnd: () => void
  // the match runs and the pointer rests, so the picture is what counts
  isAway: boolean
}

type PlacedProps = Omit<ReviewBarProps, 'index'> & { index: number | null; place: ControlsPlace }

// on the picture of a wide page while a set of moments is watched
export function ReviewBar({ place, index, ...bar }: PlacedProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  const Controls = place === 'edges' ? EdgeControls : DockControls

  return (
    <div ref={barRef} className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-video max-lg:hidden">
      <Controls {...bar} index={index ?? 0} />
    </div>
  )
}

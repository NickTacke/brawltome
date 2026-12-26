import { useRef } from 'react'
import { useFocusRelease } from '../moments/use-focus-release'
import { DockControls } from './DockControls'
import { EdgeControls } from './EdgeControls'

export type ReviewBarProps = {
  index: number
  count: number
  step: (direction: -1 | 1) => void
  again: () => void
  // where the reader came from
  back: { title: string; go: () => void } | null
  // what is being watched
  name: string
  // ends it where there is nothing to go back to
  onEnd: () => void
  // the match runs and the pointer rests, so the picture is what counts
  isAway: boolean
}

type PlacedProps = ReviewBarProps & { place: 'edges' | 'dock' }

// on the picture of a wide page while a set of moments is watched
export function ReviewBar({ place, ...bar }: PlacedProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useFocusRelease(barRef)

  const Controls = place === 'edges' ? EdgeControls : DockControls

  return (
    <div ref={barRef} className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-video max-lg:hidden">
      <Controls {...bar} />
    </div>
  )
}

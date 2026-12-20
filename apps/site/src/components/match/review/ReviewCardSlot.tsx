import type { Moment } from '@brawltome/contracts'
import type { StopCount } from '../stage/ReviewControls'
import type { LanePlayer } from './lane-players'
import { ReviewCard } from './ReviewCard'

type ReviewCardSlotProps = {
  // null while it plays on to the next stop
  moment: Moment | null
  lanes: LanePlayer[]
  count: StopCount
}

// the slot keeps a card's height between stops, so the page below stays put. px-6 is the page's gutter, as the stage
// runs to the screen's edges
export function ReviewCardSlot({ moment, lanes, count }: ReviewCardSlotProps) {
  return (
    <div className="min-h-[8.5rem] px-6 pt-2">
      {moment ? (
        <div data-review-card className="rounded-lg bg-raised/40 p-3 ring-1 ring-line/50">
          <ReviewCard moment={moment} lanes={lanes} count={count} isWide={false} />
        </div>
      ) : null}
    </div>
  )
}

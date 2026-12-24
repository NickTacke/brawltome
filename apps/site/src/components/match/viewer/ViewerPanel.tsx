import type { MatchInsights } from '@brawltome/contracts'
import type { Timeline } from '@brawltome/replay-core'
import type { LanePlayer } from '../review/lane-players'
import { MatchTimeline } from '../review/MatchTimeline'
import type { TimeStore } from './time-store'
import { useStoreValue } from './time-store'
import type { ViewerReviewMode } from './use-viewer-review'
import { ViewerReviewCard } from './ViewerReviewCard'

type ViewerPanelProps = {
  insights: MatchInsights
  // the replay read once more for the hover readout's damage; null while it loads
  timeline: Timeline | null
  selectedSlot: number
  time: TimeStore
  review: ViewerReviewMode
  lanes: LanePlayer[]
  onSeek: (timeMs: number) => void
}

type FollowingLanesProps = Omit<ViewerPanelProps, 'lanes'>

// reads the clock itself, so only the lanes draw again each frame and not the viewer around them
function FollowingLanes({ insights, timeline, selectedSlot, time, review, onSeek }: FollowingLanesProps) {
  const timeMs = useStoreValue(time)

  return (
    <MatchTimeline
      insights={insights}
      timeline={timeline}
      selectedSlot={selectedSlot}
      timeMs={timeMs}
      onSeek={onSeek}
      stops={review.stops}
      stopIndex={review.index}
      onGoTo={review.goTo}
      opensBelow={false}
      hasSliderKeys
    />
  )
}

// under the viewer's control bar, so it goes fullscreen with the replay: the damage lanes, and the review's card
export function ViewerPanel({ lanes, ...lanesProps }: ViewerPanelProps) {
  return (
    <div className="pt-3">
      <div className="px-3">
        <FollowingLanes {...lanesProps} />
      </div>
      {lanesProps.review.isReview ? <ViewerReviewCard review={lanesProps.review} lanes={lanes} /> : null}
    </div>
  )
}

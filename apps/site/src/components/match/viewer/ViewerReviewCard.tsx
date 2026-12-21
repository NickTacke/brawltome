import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import type { ComponentType } from 'react'
import type { LanePlayer } from '../review/lane-players'
import { ReviewCard } from '../review/ReviewCard'
import type { StopCount } from '../stage/ReviewControls'
import { usePhoneLayout } from '../use-phone-layout'
import type { ViewerReviewMode } from './use-viewer-review'

const stopButton =
  'flex size-7 shrink-0 phone:size-11 cursor-pointer items-center justify-center rounded-md text-soft transition-colors hover:bg-raised hover:text-strong disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent'

type StopButtonProps = {
  label: string
  keyName: string
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  isEnabled: boolean
  onPress: () => void
}

function StopButton({ label, keyName, Icon, isEnabled, onPress }: StopButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} (${keyName})`}
      disabled={!isEnabled}
      onClick={onPress}
      className={stopButton}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  )
}

type ViewerReviewCardProps = { review: ViewerReviewMode; lanes: LanePlayer[] }

// under the viewer's control bar, so it goes fullscreen with the replay. its height stays between stops, so the page
// below doesn't move. on a phone the buttons go over the card, which needs the full width
export function ViewerReviewCard({ review, lanes }: ViewerReviewCardProps) {
  const isPhone = usePhoneLayout()
  const count: StopCount = { index: review.index, total: review.stops.length, onReplay: review.replay }
  const moment = review.explained

  return (
    <div className="flex min-h-[8.5rem] items-start gap-3 p-3 phone:min-h-0 phone:flex-col-reverse phone:items-stretch phone:gap-1">
      <div className="min-w-0 flex-1 phone:min-h-[8.5rem]">
        {moment ? (
          <div data-review-card>
            <ReviewCard moment={moment} lanes={lanes} count={count} isWide={!isPhone} />
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-0.5 phone:justify-end">
        <StopButton
          label="Previous stop"
          keyName="P"
          Icon={ChevronLeft}
          isEnabled={review.canStepBack}
          onPress={() => review.step(-1)}
        />
        <StopButton
          label="Replay stop"
          keyName="R"
          Icon={RotateCcw}
          isEnabled={review.index >= 0}
          onPress={review.replay}
        />
        <StopButton
          label="Next stop"
          keyName="N"
          Icon={ChevronRight}
          isEnabled={review.canStepOn}
          onPress={() => review.step(1)}
        />
      </div>
    </div>
  )
}

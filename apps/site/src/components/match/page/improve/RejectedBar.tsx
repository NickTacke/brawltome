import { ReviewBar } from './ReviewBar'
import type { MarkSet } from './read-step-run'
import type { Review } from './use-review'

type RejectedBarProps = {
  place: 'edges' | 'dock'
  isAway: boolean
  review: Review
  isReview: boolean
  // the clips of a pressed mark, which come before the review
  set: MarkSet | null
}

// the two sets of controls that were turned down, kept only to compare the new one with
export function RejectedBar({ place, isAway, review, isReview, set }: RejectedBarProps) {
  if (set) {
    return (
      <ReviewBar
        place={place}
        isAway={isAway}
        name={set.name}
        index={set.index}
        count={set.count}
        step={set.step}
        again={set.replay}
        back={{ title: set.title, go: set.goBack }}
        onEnd={set.goBack}
      />
    )
  }

  if (!isReview || review.index === null) {
    return null
  }

  return (
    <ReviewBar
      place={place}
      isAway={isAway}
      name={review.group?.name ?? ''}
      index={review.index}
      count={review.count}
      step={review.step}
      again={review.again}
      back={null}
      onEnd={review.leave}
    />
  )
}

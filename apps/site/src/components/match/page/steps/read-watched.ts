import type { StoryMoment } from '../match-story'
import type { MomentDrive } from '../moments/use-moment-drive'
import type { SetSteps } from '../moments/use-skip'
import type { PanelStep } from '../review/ReviewPanel'
import type { Review } from '../review/use-review'
import type { MarkSet } from './read-step-run'
import { panelStepOf, runOfOpening, runOfReview, runOfSet } from './read-step-run'
import type { StepRun } from './step-run'

type WatchedArgs = {
  moments: StoryMoment[]
  drive: Pick<MomentDrive, 'watched' | 'opened' | 'shown' | 'step' | 'replay' | 'close'>
  review: Review
  // null while no mark further down the page leads the replay
  set: MarkSet | null
  // the review is what stands beside the replay
  isReview: boolean
}

type Watching = {
  // what the picture says, only ever of the last thing that was asked for
  run: StepRun | null
  // what the previous and next keys and buttons go through. null for the openings the list shows
  steps: SetSteps | null
  // the way on in the review's panel, and where in the review that is
  advance: PanelStep
  reviewRun: StepRun | null
}

function stepsOfSet({ count, step }: MarkSet): SetSteps | null {
  return count > 1 ? { step, hasPrevious: true, hasNext: true } : null
}

function stepsOfReview({ index, count, step }: Review): SetSteps {
  return { step, hasPrevious: (index ?? 0) > 0, hasNext: (index ?? -1) < count - 1 }
}

export function readWatched({ moments, drive, review, set, isReview }: WatchedArgs): Watching {
  const { watched } = drive
  const reviewRun = runOfReview(review)
  const isSetOn = watched === 'set' && set !== null
  // also between two stops, once the replay was moved by hand
  const isReviewOn = watched === 'review' || (isReview && watched !== 'opening' && !isSetOn)
  const advance = panelStepOf(review, reviewRun, isReviewOn)

  if (isSetOn) {
    return { run: runOfSet(set, moments), steps: stepsOfSet(set), advance, reviewRun }
  }

  if (isReviewOn) {
    return { run: watched === 'review' ? reviewRun : null, steps: stepsOfReview(review), advance, reviewRun }
  }

  return { run: watched === 'opening' ? runOfOpening(moments, drive) : null, steps: null, advance, reviewRun }
}

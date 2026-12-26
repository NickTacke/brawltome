import type { Clip } from '../clips/clip'
import type { StoryMoment } from '../match-story'
import type { PanelStep } from './ReviewPanel'
import type { StepRun } from './step-run'
import { calledOfClip, calledOfMoment } from './step-run'
import type { Review } from './use-review'

// the review from the stop it is on: on to the next one, and out after the last
export function runOfReview(review: Review): StepRun | null {
  const { current, group, index, count } = review

  if (!current || !group || index === null) {
    return null
  }

  const isLast = index === count - 1
  const isAlone = group.stops.length === 1

  return {
    title: group.name,
    place: isAlone ? null : { index: group.stops.indexOf(current), count: group.stops.length },
    called: calledOfMoment(current),
    onward: isLast
      ? { label: 'Done', keyName: null, go: review.leave }
      : { label: 'Next', keyName: 'N', go: () => review.step(1) },
    again: review.again,
    previous: count > 1 ? { isOn: index > 0, go: () => review.step(-1) } : null,
    leave: isLast ? null : { label: 'Close', go: review.leave },
  }
}

// the clips of a mark that was pressed further down the page
export type MarkSet = {
  // the section the mark is in
  title: string
  name: string
  clip: Clip | null
  index: number
  count: number
  step: (direction: -1 | 1) => void
  replay: () => void
  goBack: () => void
}

// a pressed mark's clips go round, as they begin at the one that was pressed. the way out is back to the mark
export function runOfSet(set: MarkSet, moments: StoryMoment[]): StepRun | null {
  const { title, name, clip, index, count, step, replay, goBack } = set

  if (!clip) {
    return null
  }

  const back = { label: `Back to ${title.toLowerCase()}`, go: goBack }
  const hasOthers = count > 1

  return {
    title: name,
    place: hasOthers ? { index, count } : null,
    called: calledOfClip(clip, moments),
    onward: hasOthers ? { label: 'Next', keyName: 'N', go: () => step(1) } : { ...back, keyName: null },
    again: replay,
    previous: hasOthers ? { isOn: true, go: () => step(-1) } : null,
    leave: hasOthers ? back : null,
  }
}

// the panel's one button: it starts the review and then goes on from the stop it is on
export function panelStepOf(review: Review, run: StepRun | null): PanelStep {
  if (!run) {
    return { label: 'Start review', keyName: null, isLit: true, go: review.start }
  }

  return { ...run.onward, isLit: false }
}

// as it was with the controls that were turned down
export function rejectedPanelStepOf(review: Review): PanelStep {
  const hasStarted = review.current !== null

  return { label: hasStarted ? 'Start over' : 'Start review', keyName: null, isLit: !hasStarted, go: review.start }
}

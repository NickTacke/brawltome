import { useRef, useState } from 'react'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { StoryMoment } from '../match-story'
import type { MomentFilter } from './moment-progress'
import { isShown, neighbourOf, progressAt } from './moment-progress'
import type { ReplayAccess } from './use-replay-run'
import { useReplayRun } from './use-replay-run'

// so what led up to a moment is seen
const leadInMs = 1100

// state with a ref beside it for the viewer's callbacks, which can fire before the page has drawn the new state
function useNowState<Value>(initial: Value) {
  const [shown, setShown] = useState(initial)
  const ref = useRef(initial)

  const set = (next: Value) => {
    ref.current = next
    setShown(next)
  }

  return [shown, set, ref] as const
}

// the moment asked for, until the replay reaches it
function useTarget() {
  const [target, setMoment, momentRef] = useNowState<StoryMoment | null>(null)

  // once the clock is at the moment asked for, that is simply the current one
  const reachTarget = (timeMs: number) => {
    if (momentRef.current && timeMs >= momentRef.current.startMs) {
      setMoment(null)
    }
  }

  return { target: target?.index ?? null, setTarget: setMoment, reachTarget }
}

type Drive = ReplayAccess & { moments: StoryMoment[] }

// how the page plays the match moment by moment: a click plays one, and with stops on the replay halts after each
export function useMomentDrive({ viewer, clock, moments }: Drive) {
  const [filter, setFilter] = useState<MomentFilter>({ slot: null, isKosOnly: false })
  const [isStopping, setStopping, isStoppingRef] = useNowState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const { target, setTarget, reachTarget } = useTarget()
  // the moment the replay halts after, on the way there and once it has
  const [stop, setStop, stopRef] = useNowState<number | null>(null)
  const run = useReplayRun({ viewer, clock })
  const shown = moments.filter((moment) => isShown(moment, filter))

  const headFor = (moment: StoryMoment, fromMs?: number) => {
    setStop(moment.index)
    run.headFor(moment.endMs, fromMs)
  }

  const goTo = (moment: StoryMoment) => {
    if (!viewer || !clock) {
      return
    }

    const fromMs = Math.max(moment.startMs - leadInMs, 0)

    setTarget(moment)
    setHasStarted(true)

    if (isStoppingRef.current) {
      return headFor(moment, fromMs)
    }

    setStop(null)
    run.playFrom(fromMs)
  }

  // on to the next stop from where the clock is, or to the end when there is none
  const headOn = () => {
    // one opening can end inside another, so the nearest stop isn't always the next one to begin
    const [ahead] = shown
      .filter((moment) => run.isAhead(moment.endMs))
      .toSorted((left, right) => left.endMs - right.endMs)

    if (ahead) {
      headFor(ahead)
    } else {
      setStop(null)
    }
  }

  // the clock was moved: whatever was asked for before is over, and with stops on a playing replay heads for the next
  const leaveStop = () => {
    setTarget(null)
    setStop(null)
    run.forgetStop()

    if (isStoppingRef.current && run.isPlaying()) {
      headOn()
    }
  }

  const seekTo = (timeMs: number) => {
    if (!viewer || !clock) {
      return
    }

    setHasStarted(true)
    viewer.seek(stepOfTime(clock, timeMs))
    leaveStop()
  }

  const onPlaying = (isPlaying: boolean) => {
    run.onPlaying(isPlaying)

    if (!isPlaying) {
      return
    }

    setHasStarted(true)

    if (isStoppingRef.current && !run.isHeading()) {
      headOn()
    }
  }

  const switchStopping = () => {
    const isOn = !isStoppingRef.current

    setStopping(isOn)

    if (!isOn) {
      setStop(null)

      return run.letGo()
    }

    const next = shown.find((moment) => run.isAhead(moment.endMs)) ?? shown[0]

    return next ? goTo(next) : undefined
  }

  const currentIndex = () => {
    const nowMs = clock ? timeOfStep(clock, run.stepNow()) : 0

    return target ?? progressAt(moments, nowMs, stopRef.current).index
  }

  const step = (direction: -1 | 1) => {
    const next = neighbourOf(shown, currentIndex(), direction)

    return next ? goTo(next) : undefined
  }

  const replay = () => {
    const current = moments[currentIndex()]

    return current ? goTo(current) : undefined
  }

  // at the end it starts the match again, as the viewer's own button does
  const togglePlay = () => viewer?.toggle()

  const onStep = (step: number) => {
    run.onStep(step)

    if (clock) {
      reachTarget(timeOfStep(clock, step))
    }
  }

  return {
    filter,
    setFilter,
    shown,
    isStopping,
    switchStopping,
    target,
    stop,
    hasStarted,
    goTo,
    step,
    replay,
    togglePlay,
    seekTo,
    onPlaying,
    onStep,
    // the viewer's own keys and controls moved the clock
    onSeek: leaveStop,
  }
}

export type MomentDrive = ReturnType<typeof useMomentDrive>

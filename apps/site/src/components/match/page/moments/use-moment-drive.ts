import { useRef, useState } from 'react'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import type { StoryMoment } from '../match-story'
import { haltOfMoment } from '../match-story'
import type { MomentFilter } from './moment-progress'
import { isShown, momentOf, neighbourOf, progressAt } from './moment-progress'
import type { ReplayAccess } from './use-replay-run'
import { useReplayRun } from './use-replay-run'

// so what led up to a moment is seen
const leadInMs = 1500

const everything: MomentFilter = { slot: null, isKosOnly: false }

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

// what was clicked: where it begins, the hit it halts on, and its moment when the list holds it. it is over once the
// replay is moved or plays on past it
type Asked = { startMs: number; haltMs: number; moment: StoryMoment | null }

type Drive = ReplayAccess & { moments: StoryMoment[] }

// how the page plays the match moment by moment: a click plays one and the replay halts on its hit, and with stops on it
// halts on the first hit of every other one too
export function useMomentDrive({ viewer, clock, moments }: Drive) {
  const [filter, setFilter] = useState<MomentFilter>(everything)
  const [isStopping, setStopping, isStoppingRef] = useNowState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const { target, setTarget, reachTarget } = useTarget()
  // the moment the replay halts on, on the way there and once it has
  const [stop, setStop, stopRef] = useNowState<number | null>(null)
  const askedRef = useRef<Asked | null>(null)
  const run = useReplayRun({ viewer, clock })
  const shown = moments.filter((moment) => isShown(moment, filter))

  // from a little before it, and no further than its hit
  const play = (asked: Asked) => {
    if (!viewer || !clock) {
      return
    }

    askedRef.current = asked
    setTarget(asked.moment)
    setStop(asked.moment?.index ?? null)
    setHasStarted(true)
    run.headFor(asked.haltMs, Math.max(asked.startMs - leadInMs, 0))
  }

  const goTo = (moment: StoryMoment) => play({ startMs: moment.startMs, haltMs: haltOfMoment(moment), moment })

  // the list goes along when the clip is one of its moments
  const playClip = (clip: Clip) => {
    const own = momentOf(moments, clip)

    if (own && !isShown(own, filter)) {
      setFilter(everything)
    }

    play({ startMs: clip.startMs, haltMs: haltOf(clip), moment: own })
  }

  // on to the next stop from where the clock is, or to the end when there is none
  const headOn = () => {
    // a fall is halted on where it ends, which can be after the hits of the next moment
    const [ahead] = shown
      .filter((moment) => run.isAhead(haltOfMoment(moment)))
      .toSorted((left, right) => haltOfMoment(left) - haltOfMoment(right))

    if (ahead) {
      setStop(ahead.index)
      run.headFor(haltOfMoment(ahead))
    } else {
      setStop(null)
    }
  }

  // on from a pause: to the hit that was asked for when that is still to come, or else past it
  const playOn = () => {
    const asked = askedRef.current

    if (asked && run.isAhead(asked.haltMs)) {
      return run.headFor(asked.haltMs)
    }

    askedRef.current = null

    return isStoppingRef.current ? headOn() : setStop(null)
  }

  // the clock was moved: whatever was asked for before is over, and with stops on a playing replay heads for the next
  const leaveStop = () => {
    askedRef.current = null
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

    if (!run.isHeading()) {
      playOn()
    }
  }

  const switchStopping = () => {
    const isOn = !isStoppingRef.current

    setStopping(isOn)

    if (!isOn) {
      askedRef.current = null
      setStop(null)

      return run.letGo()
    }

    const next = shown.find((moment) => run.isAhead(haltOfMoment(moment))) ?? shown[0]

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
    if (askedRef.current) {
      return play(askedRef.current)
    }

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
    playClip,
    seekTo,
    onPlaying,
    onStep,
    // the viewer's own keys and controls moved the clock
    onSeek: leaveStop,
  }
}

export type MomentDrive = ReturnType<typeof useMomentDrive>

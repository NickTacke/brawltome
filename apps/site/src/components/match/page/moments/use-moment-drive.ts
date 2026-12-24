import type { ReplayClip } from '@brawltome/replay-viewer'
import { useEffect, useRef, useState } from 'react'
import type { Store } from '../../viewer/time-store'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import { clipFrom, savedClipOf } from '../clips/saved-clip'
import type { StoryMoment } from '../match-story'
import { haltOfMoment } from '../match-story'
import { useLatest } from '../use-latest'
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

// calls onLeft once the clip being picked is no longer the one this page made it, because it was dragged or is over
function useOwnClip(picked: Store<ReplayClip | null>, onLeft: () => void) {
  const ownRef = useRef<ReplayClip | null>(null)
  const onLeftRef = useLatest(onLeft)

  useEffect(
    () =>
      picked.subscribe(() => {
        const { current: own } = ownRef
        const clip = picked.get()

        if (own && (clip?.fromStep !== own.fromStep || clip.toStep !== own.toStep)) {
          ownRef.current = null
          onLeftRef.current()
        }
      }),
    [picked, onLeftRef],
  )

  return ownRef
}

// what was clicked: where it begins, the hit it halts on, and its moment when the list holds it. it is over once the
// replay is moved or plays on past it
type Asked = { startMs: number; endMs: number; haltMs: number; moment: StoryMoment | null }

type Drive = ReplayAccess & {
  moments: StoryMoment[]
  // the clip being picked in the viewer's save menu, which plays over and over meanwhile
  picked: Store<ReplayClip | null>
}

// how the page plays the match moment by moment: a click plays one and the replay halts on its hit, and with stops on it
// halts on the first hit of every other one too
export function useMomentDrive({ viewer, clock, moments, picked }: Drive) {
  const [filter, setFilter] = useState<MomentFilter>(everything)
  const [isStopping, setStopping, isStoppingRef] = useNowState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const { target, setTarget, reachTarget } = useTarget()
  // the moment the replay halts on, on the way there and once it has
  const [stop, setStop, stopRef] = useNowState<number | null>(null)
  const askedRef = useRef<Asked | null>(null)
  const run = useReplayRun({ viewer, clock })
  const ownClipRef = useOwnClip(picked, () => setTarget(null))
  const shown = moments.filter((moment) => isShown(moment, filter))

  // makes something else the clip that is being picked, and plays that
  const pickClip = (clip: ReplayClip, isPlaying: boolean) => {
    const moved = viewer?.setClip(clip)

    if (viewer && moved) {
      ownClipRef.current = moved
      viewer.seek(moved.fromStep)

      if (isPlaying) {
        viewer.play()
      }
    }
  }

  // from a little before it, and no further than its hit
  const play = (asked: Asked) => {
    if (!viewer || !clock) {
      return
    }

    // the list stays on the moment the clip was made of, wherever in it the replay is
    if (picked.get()) {
      pickClip(savedClipOf(clock, asked), true)

      return setTarget(asked.moment)
    }

    askedRef.current = asked
    setTarget(asked.moment)
    setStop(asked.moment?.index ?? null)
    setHasStarted(true)
    run.headFor(asked.haltMs, Math.max(asked.startMs - leadInMs, 0))
  }

  const goTo = (moment: StoryMoment) =>
    play({ startMs: moment.startMs, endMs: moment.endMs, haltMs: haltOfMoment(moment), moment })

  // the list goes along when the clip is one of its moments
  const playClip = (clip: Clip) => {
    const own = momentOf(moments, clip)

    if (own && !isShown(own, filter)) {
      setFilter(everything)
    }

    play({ startMs: clip.startMs, endMs: clip.endMs, haltMs: haltOf(clip), moment: own })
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

    if (isStoppingRef.current && run.isPlaying() && !picked.get()) {
      headOn()
    }
  }

  const seekTo = (timeMs: number) => {
    if (!viewer || !clock) {
      return
    }

    const clip = picked.get()

    if (clip) {
      pickClip(clipFrom(clock, clip, timeMs), false)

      return setTarget(null)
    }

    setHasStarted(true)
    viewer.seek(stepOfTime(clock, timeMs))
    leaveStop()
  }

  // null while no clip is picked
  const clipStartMs = () => {
    const clip = picked.get()

    return clip && clock ? timeOfStep(clock, clip.fromStep) : null
  }

  const onPlaying = (isPlaying: boolean) => {
    run.onPlaying(isPlaying)

    if (!isPlaying) {
      return
    }

    setHasStarted(true)

    if (!run.isHeading() && !picked.get()) {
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

    // a clip that is being picked stays where it is
    if (picked.get()) {
      return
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

    if (clock && !picked.get()) {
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
    clipStartMs,
    onPlaying,
    onStep,
    // the viewer's own keys and controls moved the clock
    onSeek: leaveStop,
  }
}

export type MomentDrive = ReturnType<typeof useMomentDrive>

import { useRef, useState } from 'react'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { StoryMoment } from '../match-story'
import type { MomentFilter } from './moment-progress'
import { isShown, momentOf, neighbourOf, progressAt } from './moment-progress'
import type { ReplayAccess } from './use-replay-run'
import { useReplayRun } from './use-replay-run'

// so what led up to a moment is seen
const leadInMs = 1100

const everything: MomentFilter = { slot: null, isKosOnly: false }

// the moment asked for, until the replay reaches it. the ref is for the viewer's callbacks, which can fire before the
// page has drawn the new state
function useTarget() {
  const [target, setShownTarget] = useState<number | null>(null)
  const targetRef = useRef<StoryMoment | null>(null)

  const setTarget = (moment: StoryMoment | null) => {
    targetRef.current = moment
    setShownTarget(moment?.index ?? null)
  }

  // once the clock is at the moment asked for, that is simply the current one
  const onTime = (timeMs: number) => {
    if (targetRef.current && timeMs >= targetRef.current.startMs) {
      setTarget(null)
    }
  }

  return { target, setTarget, onTime }
}

type Drive = ReplayAccess & { moments: StoryMoment[] }

// how the page plays the match moment by moment: a click plays one, and with stops on the replay halts after each
export function useMomentDrive({ viewer, clock, moments }: Drive) {
  const [filter, setFilter] = useState<MomentFilter>(everything)
  const [isStopping, setIsStopping] = useState(false)
  const isStoppingRef = useRef(false)
  const [hasStarted, setHasStarted] = useState(false)
  const { target, setTarget, onTime } = useTarget()
  const run = useReplayRun({ viewer, clock })
  const shown = moments.filter((moment) => isShown(moment, filter))

  const play = ({ startMs, endMs }: { startMs: number; endMs: number }) => {
    if (!viewer || !clock) {
      return
    }

    const fromMs = Math.max(startMs - leadInMs, 0)

    setHasStarted(true)

    return isStoppingRef.current ? run.headFor(endMs, fromMs) : run.playFrom(fromMs)
  }

  const goTo = (moment: StoryMoment) => {
    setTarget(moment)
    play(moment)
  }

  // the list goes along when the clip is one of its moments
  const playClip = (clip: Clip) => {
    const own = momentOf(moments, clip)

    setTarget(own)

    if (own && !isShown(own, filter)) {
      setFilter(everything)
    }

    play(clip)
  }

  // on to the next stop from where the clock is
  const headOn = () => {
    const ahead = shown.find((moment) => run.isAhead(moment.endMs))

    if (ahead) {
      run.headFor(ahead.endMs)
    }
  }

  const seekTo = (timeMs: number) => {
    if (!viewer || !clock) {
      return
    }

    setTarget(null)
    setHasStarted(true)
    viewer.seek(stepOfTime(clock, timeMs))

    if (isStoppingRef.current && run.isPlaying()) {
      headOn()
    }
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

    isStoppingRef.current = isOn
    setIsStopping(isOn)

    if (!isOn) {
      return run.letGo()
    }

    const next = shown.find((moment) => run.isAhead(moment.endMs)) ?? shown[0]

    return next ? goTo(next) : undefined
  }

  const currentIndex = () => {
    const nowMs = viewer && clock ? timeOfStep(clock, viewer.getStep()) : 0

    return target ?? progressAt(moments, nowMs).index
  }

  const step = (direction: -1 | 1) => {
    const next = neighbourOf(shown, currentIndex(), direction)

    return next ? goTo(next) : undefined
  }

  const replay = () => {
    const current = moments[currentIndex()]

    return current ? goTo(current) : undefined
  }

  const togglePlay = () => (run.isPlaying() ? viewer?.pause() : viewer?.play())

  // the viewer's own keys and controls moved the clock
  const onSeek = () => {
    setTarget(null)
    run.forgetStop()
  }

  return {
    filter,
    setFilter,
    shown,
    isStopping,
    switchStopping,
    target,
    hasStarted,
    goTo,
    step,
    replay,
    togglePlay,
    playClip,
    seekTo,
    onPlaying,
    onTime,
    onSeek,
  }
}

export type MomentDrive = ReturnType<typeof useMomentDrive>

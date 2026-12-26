import type { ReplayClip } from '@brawltome/replay-viewer'
import { useEffect, useRef, useState } from 'react'
import type { Store } from '../../viewer/time-store'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import { haltOf } from '../clips/clip'
import { clipFrom, savedClipOf } from '../clips/saved-clip'
import type { StoryMoment } from '../match-story'
import { saidHitsOf } from '../match-story'
import type { SearchOption } from '../search/search-option'
import { isShown } from '../search/search-option'
import { useLatest } from '../use-latest'
import { lastBegunAt, momentOf, neighbourOf, progressAt } from './moment-progress'
import { restOf } from './rest'
import type { ReplayAccess } from './use-replay-run'
import { useReplayRun } from './use-replay-run'

// so what led up to a moment is seen
const leadInMs = 1500

// going back begins the opening again once it is this far past its first hit, and goes to the one before it until then
const watchingMs = 1000

const noPicks: SearchOption[] = []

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

// calls onThere the first time the replay is there to be moved
function useOnceThere(isThere: boolean, onThere: () => void) {
  const isDoneRef = useRef(false)
  const onThereRef = useLatest(onThere)

  useEffect(() => {
    if (isThere && !isDoneRef.current) {
      isDoneRef.current = true
      onThereRef.current()
    }
  }, [isThere, onThereRef])
}

// what the replay goes through hit by hit: the stops of the review, or a mark's clips
export type Watched = 'review' | 'set'

// what was clicked: where it begins, the hit it halts on, and its moment when the list holds it. it is over once the
// replay is moved or plays on past it. an opening isn't watched hit by hit: the match plays on from it
type Asked = Pick<StoryMoment, 'startMs' | 'endMs' | 'hits' | 'ko'> & {
  haltMs: number
  moment: StoryMoment | null
  watched: Watched | null
}

type Drive = ReplayAccess & {
  moments: StoryMoment[]
  // the clip being picked in the viewer's save menu, which plays over and over meanwhile
  picked: Store<ReplayClip | null>
  // where the page's link opens the replay
  openAtMs: number | null
}

// how the page plays the match moment by moment: a click on an opening plays the match from there, and a stop of the
// review or a mark halts on its hit
export function useMomentDrive({ viewer, clock, moments, picked, openAtMs }: Drive) {
  // what the list is narrowed to
  const [picks, setPicks] = useState<SearchOption[]>(noPicks)
  const [hasStarted, setHasStarted] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const { target, setTarget, reachTarget } = useTarget()
  // the moment the replay halts on, on the way there and once it has
  const [stop, setStop, stopRef] = useNowState<number | null>(null)
  // the moment that was last asked for, to say more of it than of one that is only passed
  const [opened, setOpened] = useState<number | null>(null)
  // the moment the replay was last put on, where the list goes on from until the clock is moved
  const [placed, setPlaced, placedRef] = useNowState<number | null>(null)
  // what the page says is being watched: only ever the last thing that was asked for
  const [watched, setWatched, watchedRef] = useNowState<Watched | null>(null)
  const askedRef = useRef<Asked | null>(null)
  const run = useReplayRun({ viewer, clock })

  // what was asked for is over, wherever the replay is
  const close = () => {
    askedRef.current = null
    setOpened(null)
    setWatched(null)
  }

  // the same, when it is this that is watched and not something asked for since
  const leave = (from: Watched) => {
    if (watchedRef.current === from) {
      close()
    }
  }

  const leaveClip = () => {
    setTarget(null)
    setPlaced(null)
    close()
  }

  const ownClipRef = useOwnClip(picked, leaveClip)
  const nowMs = () => (clock ? timeOfStep(clock, run.stepNow()) : 0)
  const shown = moments.filter((moment) => isShown(moment, picks))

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

  const startOf = ({ startMs }: Asked) => Math.max(startMs - leadInMs, 0)

  // from a little before it, and on with the match
  const playThrough = (asked: Asked) => {
    close()
    setStop(null)
    setHasStarted(true)
    run.playFrom(startOf(asked))
    setOpened(asked.moment?.index ?? null)
    setPlaced(asked.moment?.index ?? null)
    setTarget(asked.moment)
  }

  // from a little before it, and no further than its hit when it is watched hit by hit
  const play = (asked: Asked) => {
    if (!viewer || !clock) {
      return
    }

    const isPicking = picked.get() !== null

    if (isPicking) {
      pickClip(savedClipOf(clock, asked), true)
    }

    if (asked.watched === null && !isPicking) {
      return playThrough(asked)
    }

    askedRef.current = asked
    setOpened(asked.moment?.index ?? null)
    setPlaced(asked.moment?.index ?? null)
    setWatched(asked.watched)
    setTarget(asked.moment)

    // the list stays on the moment the clip was made of, wherever in it the replay is
    if (isPicking) {
      return
    }

    setStop(asked.moment?.index ?? null)
    setHasStarted(true)
    run.headFor(asked.haltMs, startOf(asked))
  }

  const askedOf = (moment: StoryMoment, from: Watched | null): Asked => ({
    startMs: moment.startMs,
    endMs: moment.endMs,
    hits: saidHitsOf(moment),
    ko: moment.ko,
    haltMs: moment.startMs,
    moment,
    watched: from,
  })

  const goTo = (moment: StoryMoment, from: Watched | null = null) => play(askedOf(moment, from))

  // the list goes along when the clip is one of its moments
  const playClip = (clip: Clip, from: Watched | null) => {
    const own = momentOf(moments, clip)

    if (own && !isShown(own, picks)) {
      setPicks(noPicks)
    }

    const { startMs, endMs, hits, ko } = clip

    play({ startMs, endMs, hits, ko, haltMs: haltOf(clip), moment: own, watched: from })
  }

  // on from a pause: to the hit that was asked for when that is still to come, then to the end of its string or its
  // KO when there is more of it to see, and from there on it is the match that plays. a review and a mark's set are still
  // gone through meanwhile
  const playOn = () => {
    const asked = askedRef.current

    if (asked && run.isAhead(asked.haltMs)) {
      return run.headFor(asked.haltMs)
    }

    if (asked && restOf(asked, nowMs())) {
      return run.playOut(asked.endMs)
    }

    askedRef.current = null
    setStop(null)
  }

  // the clock was moved: whatever was asked for before is over
  const leaveStop = () => {
    setTarget(null)
    setStop(null)
    setPlaced(null)
    close()
    run.forgetStop()
  }

  const seekTo = (timeMs: number) => {
    if (!viewer || !clock) {
      return
    }

    const clip = picked.get()

    if (clip) {
      pickClip(clipFrom(clock, clip, timeMs), false)

      return leaveClip()
    }

    setHasStarted(true)
    viewer.seek(stepOfTime(clock, timeMs))
    leaveStop()
  }

  // halted there, with the list on its moment as if that had been pressed
  useOnceThere(viewer !== null && clock !== null && openAtMs !== null, () => {
    if (openAtMs === null || !clock) {
      return
    }

    // a link's time is rounded, so the frame it opens on says which moment has begun
    const openedMs = timeOfStep(clock, stepOfTime(clock, openAtMs))
    const moment = moments[lastBegunAt(moments, openedMs)]

    seekTo(openAtMs)

    if (moment) {
      setOpened(moment.index)
      setPlaced(moment.index)
    }
  })

  // null while no clip is picked
  const clipStartMs = () => {
    const clip = picked.get()

    return clip && clock ? timeOfStep(clock, clip.fromStep) : null
  }

  const onPlaying = (isPlaying: boolean) => {
    run.onPlaying(isPlaying)
    setIsRunning(isPlaying)

    if (!isPlaying) {
      return
    }

    setHasStarted(true)

    if (!run.isHeading() && !picked.get()) {
      playOn()
    }
  }

  const currentIndex = () =>
    progressAt(moments, nowMs(), { target, stop: stopRef.current, placed: placedRef.current }).index

  // the one being watched begins again when it is well on its way, or when nothing comes before it
  const previousOf = (index: number) => {
    const before = neighbourOf(shown, index, -1)
    const current = shown.find((moment) => moment.index === index)
    const isWatched = current && target === null && nowMs() > current.startMs + watchingMs

    return current && (isWatched || !before) ? current : before
  }

  // the moment a step goes to, if there is one
  const besideOf = (direction: -1 | 1) => {
    const index = currentIndex()

    return direction === 1 ? neighbourOf(shown, index, 1) : previousOf(index)
  }

  const step = (direction: -1 | 1) => {
    const next = besideOf(direction)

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
    picks,
    setPicks,
    shown,
    opened,
    watched,
    target,
    stop,
    placed,
    hasStarted,
    isRunning,
    goTo,
    besideOf,
    step,
    replay,
    togglePlay,
    leave,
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

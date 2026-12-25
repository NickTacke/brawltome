import type { Match, ViewerArt } from '@brawltome/match-drawing'
import { reportError, toError } from '@brawltome/match-drawing'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLatest } from '../hooks/use-latest'
import { canMakeVideo } from './encoder'
import type { VideoProgress, VideoSource } from './make-video'
import { makeVideo } from './make-video'
import type { Stretch } from './stretch'
import { movedClip, movedTo, wholeMatchOf, windowOf, withinMatch } from './stretch'

// the part being saved, and the part of the match the seek line shows meanwhile
type Picked = { stretch: Stretch; window: Stretch }

export type SaveState =
  | { status: 'idle' }
  // held while the seek line is pressed, when it stays where it is under the pointer
  | ({ status: 'picking'; isHeld: boolean } & Picked)
  | ({ status: 'saving'; percent: number } & Picked)
  | ({ status: 'failed' } & Picked)
  | ({ status: 'saved' } & Picked)

export type BusyState = Exclude<SaveState, { status: 'idle' }>

// whether it is the whole match that is saved, and no clip, which can be as long
export const isMatchSaved = ({ stretch, window }: BusyState): boolean => stretch === window

export type MakeVideoOptions = Partial<VideoProgress> & {
  // the whole match without one
  clip?: Stretch
  // rejects when the video can't be made this small
  maxBytes?: number
}

export type SavedVideo = {
  state: SaveState
  pick: (stretch: Stretch) => void
  // moves the clip that is being picked and answers where it went; null while none is. one that failed is picked again
  move: (wanted: Stretch) => Stretch | null
  // the same for the page, which never knows of one that failed
  setClip: (wanted: Stretch) => Stretch | null
  // a pointer is on the seek line, until it is let go
  hold: (pointerId: number) => void
  release: (pointerId: number) => void
  // shows another part of the match on the seek line, for a clip that is dragged to the line's edge
  slide: (bySteps: number) => void
  saveClip: () => void
  saveMatch: () => void
  cancel: () => void
  // a video for the page itself: nothing is downloaded, and what the bar is doing goes on
  make: (options?: MakeVideoOptions) => Promise<Blob>
}

const idle: SaveState = { status: 'idle' }
// how long the bar says that it is saved
const savedShownMs = 2000

function withoutArt(state: SaveState): SaveState {
  switch (state.status) {
    case 'saving': {
      return { status: 'failed', stretch: state.stretch, window: state.window }
    }

    case 'picking': {
      return idle
    }

    case 'idle':
    case 'saved':
    case 'failed': {
      return state
    }
  }
}

// whether this browser can make a video, known a moment after the viewer shows
export function useCanSaveVideo(): boolean {
  const [canSave, setCanSave] = useState(false)

  useEffect(() => {
    let isGone = false

    const check = async () => {
      const isSupported = await canMakeVideo()

      if (isSupported && !isGone) {
        setCanSave(true)
      }
    }

    void check()

    return () => {
      isGone = true
    }
  }, [])

  return canSave
}

function download(video: Blob, name: string): void {
  const link = document.createElement('a')

  link.href = URL.createObjectURL(video)
  link.download = name
  link.click()
  // the browser reads the file after the click
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export function videoNameOf({ teams, teamOrder, names }: Pick<Match, 'teams' | 'teamOrder' | 'names'>): string {
  // without teams everyone is in one, and each plays for themselves
  const playing = teams.length > 1 ? teams : teamOrder.map((slot) => [slot])
  const sides = playing.map((slots) => slots.map((slot) => names.get(slot) ?? `P${slot}`).join(' & '))

  return `${sides.join(' vs ').replaceAll(/[\\/:*?"<>|]/g, '')}.mp4`
}

type SavedVideoOptions = {
  getSource: () => VideoSource | null
  onError: ((error: Error) => void) | undefined
  onClipChange: ((clip: Stretch | null) => void) | undefined
}

// tells the page the clip being picked, and once more when that is over
function useClipReport(state: SaveState, onChange: SavedVideoOptions['onClipChange']): void {
  const onChangeRef = useLatest(onChange)
  const clip = state.status === 'picking' ? state.stretch : null
  const toldRef = useRef<Stretch | null>(null)

  useEffect(() => {
    if (toldRef.current !== clip) {
      toldRef.current = clip
      onChangeRef.current?.(clip)
    }
  }, [clip, onChangeRef])

  // the viewer goes with the clip still picked, such as for another match
  useEffect(
    () => () => {
      if (toldRef.current) {
        toldRef.current = null
        onChangeRef.current?.(null)
      }
    },
    [onChangeRef],
  )
}

function checkMaxBytes(maxBytes: number | undefined): void {
  if (maxBytes !== undefined && !(maxBytes > 0)) {
    throw new RangeError(`make the video: maxBytes has to be more than 0, not ${maxBytes}`)
  }
}

const goneError = () => new Error('make the video: the replay or its art is gone')

// videos the page asked for, which end with the art or the match they are drawn from
function useOwnVideos(match: Match, art: ViewerArt | null, getSource: () => VideoSource | null) {
  const jobsRef = useRef(new Set<AbortController>())
  const isGoneRef = useRef(false)

  useEffect(() => {
    const jobs = jobsRef.current

    isGoneRef.current = false

    return () => {
      isGoneRef.current = true
      jobs.forEach((job) => job.abort(goneError()))
    }
  }, [art, match.source])

  return async ({ clip, maxBytes, signal, onProgress }: MakeVideoOptions = {}): Promise<Blob> => {
    const source = getSource()
    const job = new AbortController()
    const stop = () => job.abort(signal?.reason)

    signal?.throwIfAborted()
    checkMaxBytes(maxBytes)

    // a page can keep the handle of a viewer it took away
    if (isGoneRef.current) {
      throw goneError()
    }

    if (!source) {
      throw new Error("make the video: the match's art hasn't loaded")
    }

    signal?.addEventListener('abort', stop)
    jobsRef.current.add(job)

    try {
      if (!(await canMakeVideo())) {
        throw new Error('make the video: this browser has no H.264 encoder')
      }

      job.signal.throwIfAborted()

      const { timeline } = source.match
      const stretch = clip ? withinMatch(timeline, clip) : wholeMatchOf(timeline)

      const video = await makeVideo(source, { stretch, maxBytes }, { signal: job.signal, onProgress })

      if (maxBytes !== undefined && video.size > maxBytes) {
        throw new Error(`make the video: it doesn't fit in ${maxBytes} bytes, the smallest was ${video.size}`)
      }

      return video
    } finally {
      signal?.removeEventListener('abort', stop)
      jobsRef.current.delete(job)
    }
  }
}

// the state with a ref that is ahead of the render, as a drag moves the clip more than once between two
function useSaveState() {
  const [state, showState] = useState<SaveState>(idle)
  const stateRef = useRef(state)

  const setState = useCallback((next: SaveState) => {
    stateRef.current = next
    showState(next)
  }, [])

  return { state, stateRef, setState }
}

export function useSavedVideo(match: Match, art: ViewerArt | null, options: SavedVideoOptions): SavedVideo {
  const { state, stateRef, setState } = useSaveState()
  // the pointers that are down on the seek line
  const heldByRef = useRef(new Set<number>())
  const jobRef = useRef<AbortController | null>(null)
  const make = useOwnVideos(match, art, options.getSource)

  useClipReport(state, options.onClipChange)

  const cancel = useCallback(() => {
    jobRef.current?.abort()
    jobRef.current = null
    setState(idle)
  }, [setState])

  // art that is loaded again lets go of what a video was being drawn with, and may never come back for a clip
  useEffect(
    () => () => {
      jobRef.current?.abort()
      setState(withoutArt(stateRef.current))
    },
    [art, setState, stateRef],
  )

  // another match, or a page that takes the viewer away, ends the job
  useEffect(() => cancel, [cancel, match.source])

  const isSaved = state.status === 'saved'

  useEffect(() => {
    if (!isSaved) {
      return
    }

    const timer = setTimeout(() => setState(idle), savedShownMs)

    return () => clearTimeout(timer)
  }, [isSaved, setState])

  const save = async (picked: Picked) => {
    const source = options.getSource()

    if (!source) {
      return
    }

    const job = new AbortController()

    // a percent at a time, so a long match doesn't draw the viewer again for every few frames
    const onProgress = (percent: number) => {
      if (!job.signal.aborted) {
        setState({ status: 'saving', ...picked, percent })
      }
    }

    jobRef.current?.abort()
    jobRef.current = job
    onProgress(0)

    try {
      const video = await makeVideo(source, { stretch: picked.stretch }, { signal: job.signal, onProgress })

      if (!job.signal.aborted) {
        download(video, videoNameOf(source.match))
        setState({ status: 'saved', ...picked })
      }
    } catch (error) {
      if (!job.signal.aborted) {
        reportError(options.onError, toError(error, 'save the video'))
        setState({ status: 'failed', ...picked })
      }
    }
  }

  const pick = (stretch: Stretch) => {
    jobRef.current?.abort()
    heldByRef.current.clear()
    setState({ status: 'picking', stretch, window: windowOf(match.timeline, stretch), isHeld: false })
  }

  const pickedNow = () => {
    const { current: now } = stateRef
    const canMove = now.status === 'picking' || (now.status === 'failed' && !isMatchSaved(now))

    return canMove ? now : null
  }

  const move = (wanted: Stretch) => {
    const picked = pickedNow()

    if (!picked) {
      return null
    }

    const { timeline } = match
    const isHeld = heldByRef.current.size > 0
    // a line that is held stays where it is, so a pointer that leaves it takes the clip no further than its edge
    const moved = movedClip(timeline, wanted, picked.stretch, isHeld ? picked.window : undefined)
    const isSame = moved.fromStep === picked.stretch.fromStep && moved.toStep === picked.stretch.toStep
    // a page that answers every change with setClip would go on forever if a clip that stays put counted as one
    const stretch = isSame ? picked.stretch : moved
    const window = isHeld ? picked.window : windowOf(timeline, stretch, picked.window)
    const wasHeld = picked.status === 'picking' && picked.isHeld

    if (!isSame || window !== picked.window || wasHeld !== isHeld) {
      setState({ status: 'picking', stretch, window, isHeld })
    }

    return stretch
  }

  const setClip = (wanted: Stretch) => (stateRef.current.status === 'picking' ? move(wanted) : null)

  const hold = (pointerId: number) => {
    heldByRef.current.add(pointerId)
  }

  const settle = () => {
    const { current: now } = stateRef

    if (heldByRef.current.size === 0 && now.status === 'picking' && now.isHeld) {
      move(now.stretch)
    }
  }

  const release = (pointerId: number) => {
    heldByRef.current.delete(pointerId)
    // the line moves once what is under the pointer has read where it was let go
    setTimeout(settle)
  }

  const slide = (bySteps: number) => {
    const { current: now } = stateRef

    if (now.status === 'picking') {
      setState({ ...now, window: movedTo(match.timeline, now.window, now.window.fromStep + bySteps) })
    }
  }

  const saveClip = () => {
    const picked = pickedNow()

    if (picked) {
      void save({ stretch: picked.stretch, window: picked.window })
    }
  }

  const saveMatch = () => {
    const whole = wholeMatchOf(match.timeline)

    void save({ stretch: whole, window: whole })
  }

  return { state, pick, move, setClip, hold, release, slide, saveClip, saveMatch, cancel, make }
}

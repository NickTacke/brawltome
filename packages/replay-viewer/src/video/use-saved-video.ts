import type { Match, ViewerArt } from '@brawltome/match-drawing'
import { reportError, toError } from '@brawltome/match-drawing'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLatest } from '../hooks/use-latest'
import { canMakeVideo } from './encoder'
import type { VideoProgress, VideoSource } from './make-video'
import { makeVideo } from './make-video'
import type { Stretch } from './stretch'
import { clampedTo, wholeMatchOf, withinMatch } from './stretch'

export type SaveState =
  | { status: 'idle' }
  | { status: 'picking'; stretch: Stretch }
  | { status: 'saving'; stretch: Stretch; percent: number }
  | { status: 'failed'; stretch: Stretch }

export type MakeVideoOptions = Partial<VideoProgress> & {
  // the whole match without one
  clip?: Stretch
  // rejects when the video can't be made this small
  maxBytes?: number
}

export type SavedVideo = {
  state: SaveState
  pick: (stretch: Stretch) => void
  // moves the clip that is being picked and answers where it went; null while none is
  move: (wanted: Stretch) => Stretch | null
  save: (stretch: Stretch) => void
  cancel: () => void
  // a video for the page itself: nothing is downloaded, and what the bar is doing goes on
  make: (options?: MakeVideoOptions) => Promise<Blob>
}

const idle: SaveState = { status: 'idle' }

function withoutArt(state: SaveState): SaveState {
  switch (state.status) {
    case 'saving': {
      return { status: 'failed', stretch: state.stretch }
    }

    case 'picking': {
      return idle
    }

    case 'idle':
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

export function useSavedVideo(match: Match, art: ViewerArt | null, options: SavedVideoOptions): SavedVideo {
  const [state, setState] = useState<SaveState>(idle)
  const jobRef = useRef<AbortController | null>(null)
  const make = useOwnVideos(match, art, options.getSource)

  // before the page is told, as it may move the clip right then
  const stateRef = useLatest(state)

  useClipReport(state, options.onClipChange)

  const cancel = useCallback(() => {
    jobRef.current?.abort()
    jobRef.current = null
    setState(idle)
  }, [])

  // art that is loaded again lets go of what a video was being drawn with, and may never come back for a clip
  useEffect(
    () => () => {
      jobRef.current?.abort()
      setState(withoutArt)
    },
    [art],
  )

  // another match, or a page that takes the viewer away, ends the job
  useEffect(() => cancel, [cancel, match.source])

  const save = async (stretch: Stretch) => {
    const source = options.getSource()

    if (!source) {
      return
    }

    const job = new AbortController()

    // a percent at a time, so a long match doesn't draw the viewer again for every few frames
    const onProgress = (percent: number) => {
      if (!job.signal.aborted) {
        setState({ status: 'saving', stretch, percent })
      }
    }

    jobRef.current?.abort()
    jobRef.current = job
    onProgress(0)

    try {
      const video = await makeVideo(source, { stretch }, { signal: job.signal, onProgress })

      if (!job.signal.aborted) {
        download(video, videoNameOf(source.match))
        setState(idle)
      }
    } catch (error) {
      if (!job.signal.aborted) {
        reportError(options.onError, toError(error, 'save the video'))
        setState({ status: 'failed', stretch })
      }
    }
  }

  const pick = (stretch: Stretch) => {
    jobRef.current?.abort()
    setState({ status: 'picking', stretch })
  }

  const move = (wanted: Stretch) => {
    if (stateRef.current.status !== 'picking') {
      return null
    }

    const { stretch } = stateRef.current
    const moved = clampedTo(match.timeline, wanted, stretch)

    // a page that answers every change with setClip would go on forever if a clip that stays put counted as one
    if (moved.fromStep === stretch.fromStep && moved.toStep === stretch.toStep) {
      return stretch
    }

    setState({ status: 'picking', stretch: moved })

    return moved
  }

  return {
    state,
    pick,
    move,
    save: (stretch) => void save(stretch),
    cancel,
    make,
  }
}

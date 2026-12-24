import type { Match, ViewerArt } from '@brawltome/match-drawing'
import { reportError, toError } from '@brawltome/match-drawing'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLatest } from '../hooks/use-latest'
import { canEncodeVideo } from './encoder'
import type { VideoSource } from './make-video'
import { makeVideo } from './make-video'
import type { Stretch } from './stretch'
import { clampedTo } from './stretch'

export type SaveState =
  | { status: 'idle' }
  | { status: 'picking'; stretch: Stretch }
  | { status: 'saving'; stretch: Stretch; percent: number }
  | { status: 'failed'; stretch: Stretch }

export type SavedVideo = {
  state: SaveState
  pick: (stretch: Stretch) => void
  // moves the clip that is being picked and answers where it went; null while none is
  move: (wanted: Stretch) => Stretch | null
  save: (stretch: Stretch) => void
  cancel: () => void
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
      const isSupported = await canEncodeVideo()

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

export function useSavedVideo(match: Match, art: ViewerArt | null, options: SavedVideoOptions): SavedVideo {
  const [state, setState] = useState<SaveState>(idle)
  const jobRef = useRef<AbortController | null>(null)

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
      const video = await makeVideo(source, stretch, { signal: job.signal, onProgress })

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
  }
}

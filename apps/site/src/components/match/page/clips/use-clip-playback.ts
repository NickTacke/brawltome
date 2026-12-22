import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { useStageView } from '../replay/use-stage-view'
import type { Clip } from './clip'
import { useMiniPlayer } from './use-mini-player'
import { useWayBack } from './use-way-back'

type ClipPlayback = {
  stageRef: RefObject<HTMLElement | null>
  viewer: ReplayViewerHandle | null
  playClip: (clip: Clip) => void
}

// the clips of the mark that was pressed, and which of them is on
type Pressed = { clips: Clip[]; index: number }

// what the marks below the replay do: the mini player beside them, and a press that plays the clip in the replay and
// offers its other clips and the way back
export function useClipPlayback({ stageRef, viewer, playClip }: ClipPlayback) {
  const wayBack = useWayBack()
  const [pressed, setPressed] = useState<Pressed>({ clips: [], index: 0 })

  const leaveStage = () => {
    viewer?.pause()
    wayBack.forget()
  }

  const { isSeen, whenSeen, forgetWaiting } = useStageView({ stageRef, onLeave: leaveStage })

  const playAt = (clips: Clip[], index: number) => {
    const clip = clips[index]

    if (clip) {
      setPressed({ clips, index })
      whenSeen(() => playClip(clip))
    }
  }

  const playAtTop = (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => {
    // a mark on the timeline is at the replay already, so there is no way back from it
    if (stageRef.current?.contains(mark)) {
      wayBack.forget()
    } else {
      wayBack.goUp(mark, isByKey)
    }

    playAt(clips, index)

    if (isByKey) {
      stageRef.current?.querySelector<HTMLElement>('.btv-play')?.focus({ preventScroll: true })
    } else {
      // else the next press of the space bar would press the mark again
      mark.blur()
    }
  }

  // a clip the replay hasn't been in view for yet is off with the way back
  const goBack = () => {
    forgetWaiting()
    wayBack.goBack()
  }

  const mini = useMiniPlayer(playAtTop)
  const isMiniOpen = mini.shown !== null

  // one replay plays at a time
  useEffect(() => {
    if (isMiniOpen) {
      viewer?.pause()
    }
  }, [isMiniOpen, viewer])

  const { clips, index } = pressed
  const replay = () => playAt(clips, index)
  const step = (direction: -1 | 1) => playAt(clips, (index + direction + clips.length) % clips.length)

  return { isSeen, wayBack: { title: wayBack.title, goBack, index, count: clips.length, step, replay }, mini }
}

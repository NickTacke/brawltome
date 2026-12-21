import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useStageView } from '../replay/use-stage-view'
import type { Clip } from './clip'
import { useMiniPlayer } from './use-mini-player'
import { useWayBack } from './use-way-back'

type ClipPlayback = {
  stageRef: RefObject<HTMLElement | null>
  viewer: ReplayViewerHandle | null
  playClip: (clip: Clip) => void
}

// what the marks below the replay do: the mini player beside them, and a press that plays the clip in the replay and
// offers the way back
export function useClipPlayback({ stageRef, viewer, playClip }: ClipPlayback) {
  const wayBack = useWayBack()

  const leaveStage = () => {
    viewer?.pause()
    wayBack.forget()
  }

  const { isSeen, whenSeen, forgetWaiting } = useStageView({ stageRef, onLeave: leaveStage })

  const playAtTop = (clip: Clip, mark: HTMLElement, isByKey: boolean) => {
    wayBack.goUp(mark, isByKey)
    whenSeen(() => playClip(clip))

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

  return { isSeen, wayBack: { title: wayBack.title, goBack }, mini }
}

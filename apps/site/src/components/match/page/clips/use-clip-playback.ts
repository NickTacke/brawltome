import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import type { RefObject } from 'react'
import { useState } from 'react'
import type { Watched } from '../moments/use-moment-drive'
import { useStageView } from '../replay/use-stage-view'
import type { Clip } from './clip'
import { usePointing } from './use-pointing'
import { scrollPage, useWayBack } from './use-way-back'

type ClipPlayback = {
  stageRef: RefObject<HTMLElement | null>
  viewer: ReplayViewerHandle | null
  playClip: (clip: Clip, watched: Watched | null) => void
  // the replay left the screen, and with it the mark whose clips were watched
  onLeave: () => void
}

// the clips of the mark that was pressed, and which of them is on
type Pressed = { clips: Clip[]; index: number }

// what the marks below the replay do: what is pointed at, for the film that plays it, and a press that plays the clip in
// the replay and offers its other clips and the way back
export function useClipPlayback({ stageRef, viewer, playClip, onLeave }: ClipPlayback) {
  const wayBack = useWayBack()
  const [pressed, setPressed] = useState<Pressed>({ clips: [], index: 0 })

  const leaveStage = () => {
    viewer?.pause()

    wayBack.forget()
    onLeave()
  }

  const { isSeen, isInView, isHidden, whenSeen, forgetWaiting } = useStageView({ stageRef, onLeave: leaveStage })

  // plays something in the replay, and first takes the page back to it
  const bringUp = (playIt: () => void) => {
    if (isHidden()) {
      scrollPage(0)
    }

    whenSeen(playIt)
  }

  const playAt = (index: number) => {
    const clip = pressed.clips[index]

    if (clip) {
      setPressed({ ...pressed, index })
      bringUp(() => playClip(clip, 'set'))
    }
  }

  const playAtTop = (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) => {
    const clip = clips[index]
    // a mark on the timeline is at the replay already, so there is no way back from it. most of the replay can still be
    // off the screen there
    const isAtReplay = stageRef.current?.contains(mark) ?? false

    if (isAtReplay) {
      wayBack.forget()
    } else {
      wayBack.goUp(mark, isByKey)
    }

    if (clip) {
      setPressed({ clips, index })

      if (isAtReplay) {
        bringUp(() => playClip(clip, null))
      } else {
        whenSeen(() => playClip(clip, 'set'))
      }
    }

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

  const pointing = usePointing(playAtTop)

  const { clips, index } = pressed
  const replay = () => playAt(index)
  const step = (direction: -1 | 1) => playAt((index + direction + clips.length) % clips.length)

  return {
    isSeen,
    // any of the replay is on the screen
    isInView,
    bringUp,
    forgetWaiting,
    wayBack: {
      title: wayBack.title,
      name: wayBack.name,
      goBack,
      // the one that is on, for what the picture says of it
      clip: clips[index] ?? null,
      index,
      count: clips.length,
      step,
      replay,
    },
    pointing,
  }
}

import type { RefObject } from 'react'
import { use, useEffect, useState } from 'react'
import { prefersReducedMotion } from '../../../prefers-reduced-motion'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import type { Clip } from './clip'
import { playClipLoop, showClipStill } from './clip-loop'

type LoopedClip = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  progressRef: RefObject<HTMLElement | null>
  // null while nothing is shown, so nothing is drawn either
  clip: Clip | null
  replay: MatchReplay | null
  onEnd: () => void
}

// draws the clip while there is one, and says how many of its hits have landed
export function useClipLoop({ canvasRef, progressRef, clip, replay, onEnd }: LoopedClip): number {
  const { viewer } = use(StillsContext)
  const [landed, setLanded] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current

    if (!canvas || !viewer || !clip || !replay) {
      return
    }

    const onFrame = (progress: number, nowLanded: number) => {
      setLanded(nowLanded)
      progressRef.current?.style.setProperty('scale', `${progress} 1`)
    }

    const loop = { canvas, viewer, replay, clip, onFrame, onEnd }

    return prefersReducedMotion() ? showClipStill(loop) : playClipLoop(loop)
  }, [canvasRef, progressRef, clip, replay, viewer, onEnd])

  return landed
}

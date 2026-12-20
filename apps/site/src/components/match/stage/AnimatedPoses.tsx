import type { StageBox } from '@brawltome/contracts'
import { useEffect, useRef } from 'react'
import type { DrawnMatch } from './draw-moment'
import { LegendTags } from './LegendTags'
import type { Camera } from './play-camera'
import type { Pose } from './pose'
import { StageSpinner } from './StageSpinner'
import { useCanvasSize } from './use-canvas-size'
import { useHeldFor } from './use-held-for'
import { useMomentDrawing } from './use-moment-drawing'

// a sheet often comes in a frame or two late
const spinnerDelayMs = 250

type AnimatedPosesProps = {
  match: DrawnMatch
  poses: Pose[]
  selectedSlot: number
  box: StageBox
  camera: Camera
  timeMs: number
  onBuffering: (isBuffering: boolean) => void
}

export function AnimatedPoses({ match, poses, selectedSlot, box, camera, timeMs, onBuffering }: AnimatedPosesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // the canvas covers the frame
  const frame = useCanvasSize(canvasRef)
  const isBuffering = useMomentDrawing({ canvasRef, canvasSize: frame, match, camera, timeMs })
  const isSpinnerShown = useHeldFor(isBuffering, spinnerDelayMs)

  useEffect(() => onBuffering(isBuffering), [isBuffering, onBuffering])

  // unmounting mid-wait frees the clock
  useEffect(() => () => onBuffering(false), [onBuffering])

  return (
    <>
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />
      <LegendTags poses={poses} selectedSlot={selectedSlot} box={box} camera={camera} frame={frame} />
      {isSpinnerShown ? <StageSpinner label="Loading the art for this moment" /> : null}
    </>
  )
}

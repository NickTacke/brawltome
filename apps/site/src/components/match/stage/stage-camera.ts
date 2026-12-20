import type { Stage } from '@brawltome/contracts'
import { cameraAt } from '@brawltome/replay-player'
import type { CameraMode } from './camera-mode'
import type { Camera } from './play-camera'
import { cameraOn, fixedCamera } from './play-camera'
import { stepAt } from './playback-timeline'
import type { Legends } from './use-legends'

export type CameraSource = { mode: CameraMode; legends: Legends; stage: Stage }

// the game's camera needs the legends' art and timeline, so the whole stage shows until they load
export function cameraNow({ mode, legends, stage }: CameraSource, timeMs: number): Camera {
  const wholeStage = fixedCamera(stage.box)

  if (!stage.hasAnimations || mode === 'stage') {
    return wholeStage
  }

  if (legends.state !== 'ready' || !legends.track || !legends.timeline) {
    return wholeStage
  }

  const view = cameraAt(legends.track, stepAt(legends.timeline, timeMs))

  return view ? cameraOn(view) : wholeStage
}

// a change makes the view glide onto the new path
export function cameraPathKey({ mode, legends }: CameraSource): string {
  if (mode === 'game') {
    return `game ${legends.state}`
  }

  return mode
}

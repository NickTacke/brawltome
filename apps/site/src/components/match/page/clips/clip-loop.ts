import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { stepOfTime, timeOfStep } from '../../viewer/use-viewer-review'
import { drawLive } from '../replay/live-drawing'
import type { MatchReplay } from '../replay/match-replay'
import { fitToBox } from '../replay/stills'
import type { Clip } from './clip'
import { landedAt, loopOf, paceAt } from './clip'
import { clipCamera } from './clip-camera'

const shape = 16 / 9
// a tab that was away, or a slow frame, moves the clip on by no more than this
const longestFrameMs = 50
// a hit shows two steps late, once the target is in the pose it knocks them into
const impactMs = 34

export type ClipLoop = {
  canvas: HTMLCanvasElement
  viewer: ReplayViewerHandle
  replay: MatchReplay
  clip: Clip
  // progress goes from 0 to 1, landed is how many of the clip's hits have
  onFrame: (progress: number, landed: number) => void
  onEnd: () => void
}

// draws one moment of a clip, and says whether all of its art was there. a clip that moves plays on without a map or
// a portrait that is slow, which only a picture that stays has to be drawn again for
function createPainter({ canvas, viewer, replay, clip }: ClipLoop, isMoving: boolean): (timeMs: number) => boolean {
  const { source } = replay
  const { fromMs, toMs } = loopOf(clip)
  const range = { fromStep: stepOfTime(source, fromMs), toStep: stepOfTime(source, toMs) }
  const viewAt = clipCamera(replay, clip, range, shape)

  return (timeMs) => {
    const step = stepOfTime(source, timeMs)

    return (
      fitToBox(canvas) &&
      viewer.drawStill(canvas, {
        step,
        view: viewAt(step),
        showBubbles: false,
        isMoving,
        drawOverlay: (ctx, frame) => drawLive(ctx, frame, replay),
      })
    )
  }
}

// calls back every frame with the time since the one before, until it is stopped
function everyFrame(run: (passedMs: number) => void): () => void {
  let before = performance.now()
  let isStopped = false

  const next = (now: number) => {
    if (isStopped) {
      return
    }

    run(Math.min(now - before, longestFrameMs))
    before = now
    requestAnimationFrame(next)
  }

  requestAnimationFrame(next)

  return () => {
    isStopped = true
  }
}

// plays the clip again and again, and returns what stops it
export function playClipLoop(loop: ClipLoop): () => void {
  const { clip, onFrame, onEnd } = loop
  const { source } = loop.replay
  const { fromMs, toMs } = loopOf(clip)
  const paint = createPainter(loop, true)
  let atMs = fromMs

  return everyFrame((passedMs) => {
    // the clock waits for art that is still on its way
    if (paint(atMs)) {
      atMs += passedMs * paceAt(clip, atMs)
    }

    onFrame((atMs - fromMs) / (toMs - fromMs), landedAt(clip, timeOfStep(source, stepOfTime(source, atMs))))

    if (atMs > toMs) {
      atMs = fromMs
      onEnd()
    }
  })
}

// shows the clip's first hit and nothing that moves, for who asked for less motion
export function showClipStill(loop: ClipLoop): () => void {
  const { clip, onFrame } = loop
  const { fromMs, toMs } = loopOf(clip)
  const paint = createPainter(loop, false)
  const hitMs = clip.startMs + impactMs

  const stop = everyFrame(() => {
    onFrame((hitMs - fromMs) / (toMs - fromMs), clip.hits.length)

    if (paint(hitMs)) {
      stop()
    }
  })

  return stop
}

// a stretch of the match as an mp4, drawn and encoded in the browser that shows it
import type { Match, OverlayFrame, Overlays, ViewerArt } from '@brawltome/match-drawing'
import { cameraFor, drawFrame, prefersStill, sidekicksFor, stockPaths, wholeStageView } from '@brawltome/match-drawing'
import { stepMsOf } from '@brawltome/replay-core'
import type { Knockout } from '../knockouts'
import type { CameraMode } from '../ui/Controls'
import { drawHud } from './draw-hud'
import { drawInputs } from './draw-inputs'
import { createFrameEncoder, VIDEO } from './encoder'
import type { LoadedPictures } from './pictures'
import { loadPictures } from './pictures'
import type { Stretch } from './stretch'
import { bitsPerSecFor, videoMsOf } from './stretch'

export type VideoSource = {
  match: Match
  art: ViewerArt
  knockouts: Knockout[]
  overlays: Overlays
  camera: CameraMode
  trailSteps: number
  drawOverlay: ((ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void) | undefined
  fontFamily: string
}

export type VideoProgress = { signal: AbortSignal; onProgress?: (percent: number) => void }

// how long drawing may hold the page before it gets a turn
const turnMs = 12
const artTimeoutMs = 15_000

// lets the page draw and answer presses. a message isn't slowed down in a tab that is away, as a timer is
function pageTurn(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()

    port1.onmessage = () => {
      port1.close()
      resolve()
    }

    port2.postMessage(null)
  })
}

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

// a draw call that throws is left out of the picture, and the viewer has reported it already
const ignoreError = () => undefined

// answers whether everything on the picture was there to be drawn
type Paint = (step: number) => boolean

function framePainter(source: VideoSource, ctx: CanvasRenderingContext2D, pictures: LoadedPictures): Paint {
  const { match, art, overlays, camera, knockouts, trailSteps, drawOverlay, fontFamily } = source
  const { width, height } = VIDEO
  const cameraTrack = camera === 'game' ? cameraFor(match, 1, width / height) : undefined
  const sidekicks = overlays.sidekicks ? sidekicksFor(match, cameraTrack, overlays.stage) : undefined
  const paths = overlays.path ? stockPaths(match) : undefined
  const isShaking = overlays.shake && cameraTrack !== undefined && !prefersStill()
  const drawn = { match, art: art.forStills ?? art, overlays, sidekicks, paths, trailSteps, isShaking, fontFamily }
  const viewAt = (step: number) => (cameraTrack ? cameraTrack.at(step) : wholeStageView(match, overlays.stage))

  return (step) => {
    const view = viewAt(step) ?? match.bounds
    const size = { width, height, pixelRatio: 1 }
    const isWhole = drawFrame({ ...drawn, ...size, ctx, step, view, drawOverlay, onError: ignoreError })

    drawHud(ctx, { match, step, overlays, knockouts, pictures, fontFamily })

    if (overlays.inputs && match.has.inputs) {
      drawInputs(ctx, { match, step, fontFamily })
    }

    return isWhole && !art.arePicturesComing?.()
  }
}

// a player whose art never comes is drawn as the viewer draws them
async function paintWhole(paint: Paint, step: number, signal: AbortSignal): Promise<void> {
  const giveUpAt = performance.now() + artTimeoutMs

  while (!paint(step) && performance.now() < giveUpAt) {
    await pause(20)
    signal.throwIfAborted()
  }
}

function createCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = Object.assign(document.createElement('canvas'), { width: VIDEO.width, height: VIDEO.height })
  const ctx = canvas.getContext('2d', { alpha: false })

  if (!ctx) {
    throw new Error('make the video: the browser gives no canvas')
  }

  return { canvas, ctx }
}

export async function makeVideo(source: VideoSource, stretch: Stretch, progress: VideoProgress): Promise<Blob> {
  const { signal, onProgress } = progress
  const { timeline } = source.match
  const videoMs = videoMsOf(timeline, stretch)
  const frameCount = Math.max(1, Math.floor((videoMs * VIDEO.fps) / 1000))
  const stepsPerFrame = 1000 / VIDEO.fps / stepMsOf(timeline)
  const { canvas, ctx } = createCanvas()
  const paint = framePainter(source, ctx, await loadPictures(source.match, source.overlays, signal))
  const encoder = createFrameEncoder(bitsPerSecFor(videoMs))
  let turnEndsAt = performance.now() + turnMs
  let toldPercent = 0

  // ends the wait for its last frames too
  signal.addEventListener('abort', encoder.close)

  try {
    for (let index = 0; index < frameCount; index += 1) {
      await paintWhole(paint, Math.min(stretch.fromStep + index * stepsPerFrame, stretch.toStep), signal)
      encoder.add(canvas, index)

      const percent = Math.floor((index / frameCount) * 100)

      if (percent > toldPercent) {
        toldPercent = percent
        onProgress?.(percent)
      }

      while (encoder.isBusy() || performance.now() > turnEndsAt) {
        await (encoder.isBusy() ? encoder.nextTaken() : pageTurn())
        signal.throwIfAborted()
        turnEndsAt = performance.now() + turnMs
      }
    }

    const video = await encoder.finish()

    signal.throwIfAborted()

    return video
  } catch (error) {
    // an encoder that was closed by the abort fails with an error of its own
    signal.throwIfAborted()

    throw error
  } finally {
    signal.removeEventListener('abort', encoder.close)
    encoder.close()
  }
}

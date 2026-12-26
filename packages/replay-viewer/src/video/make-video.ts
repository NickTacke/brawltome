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
import { bitsPerSecFor, lowerBitsPerSec, mostBytesFor, videoMsOf } from './stretch'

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

export type VideoWish = {
  stretch: Stretch
  // Discord's limits without one
  maxBytes?: number | undefined
}

export type VideoProgress = { signal: AbortSignal; onProgress?: (percent: number) => void }

// how long drawing may hold the page before it gets a turn
const turnMs = 12
const artTimeoutMs = 15_000
const mostRetries = 2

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

// whether the match on the picture was whole, and whether the map behind it still gets better
type Painted = { isWhole: boolean; arePicturesComing: boolean }
type Paint = (step: number) => Painted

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

    return { isWhole, arePicturesComing: art.arePicturesComing?.() ?? false }
  }
}

// a player without art is drawn as the viewer draws them. one whose art is on its way is left out of a picture, so a
// video that would lose them isn't made. the map's pictures are waited for once, and the video goes on without them
async function paintWhole({ paint, picturesUntilMs }: Film, step: number, signal: AbortSignal): Promise<void> {
  const giveUpAt = performance.now() + artTimeoutMs

  for (;;) {
    const { isWhole, arePicturesComing } = paint(step)

    if (isWhole && (!arePicturesComing || performance.now() >= picturesUntilMs)) {
      return
    }

    if (!isWhole && performance.now() >= giveUpAt) {
      throw new Error(`make the video: the art of step ${Math.round(step)} is still loading`)
    }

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

type Film = {
  canvas: HTMLCanvasElement
  paint: Paint
  picturesUntilMs: number
  stretch: Stretch
  frameCount: number
  stepsPerFrame: number
}

// passes a percent on once, when it goes up
function percentTeller(onProgress: VideoProgress['onProgress']): (percent: number) => void {
  let toldPercent = 0

  return (percent) => {
    if (percent > toldPercent) {
      toldPercent = percent
      onProgress?.(percent)
    }
  }
}

async function encodeFilm(film: Film, bitsPerSec: number, { signal, onProgress }: VideoProgress): Promise<Blob> {
  const { canvas, stretch, frameCount, stepsPerFrame } = film
  const encoder = createFrameEncoder(bitsPerSec)
  const tellPercent = percentTeller(onProgress)
  let turnEndsAt = performance.now() + turnMs

  // ends the wait for its last frames too
  signal.addEventListener('abort', encoder.close)

  try {
    for (let index = 0; index < frameCount; index += 1) {
      await paintWhole(film, Math.min(stretch.fromStep + index * stepsPerFrame, stretch.toStep), signal)
      encoder.add(canvas, index)

      tellPercent(Math.floor((index / frameCount) * 100))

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

// a video that comes out too big is made again with less, and one that never fits is the smallest there was
export async function makeVideo(source: VideoSource, wish: VideoWish, progress: VideoProgress): Promise<Blob> {
  const { timeline } = source.match
  const videoMs = videoMsOf(timeline, wish.stretch)
  const mostBytes = wish.maxBytes ?? mostBytesFor(videoMs)
  const { canvas, ctx } = createCanvas()

  const film: Film = {
    canvas,
    paint: framePainter(source, ctx, await loadPictures(source.match, source.overlays, progress.signal)),
    picturesUntilMs: performance.now() + artTimeoutMs,
    stretch: wish.stretch,
    frameCount: Math.max(1, Math.floor((videoMs * VIDEO.fps) / 1000)),
    stepsPerFrame: 1000 / VIDEO.fps / stepMsOf(timeline),
  }

  let bitsPerSec = bitsPerSecFor(videoMs, mostBytes)
  let video = await encodeFilm(film, bitsPerSec, progress)

  for (let retry = 0; retry < mostRetries && video.size > mostBytes; retry += 1) {
    bitsPerSec = lowerBitsPerSec(bitsPerSec, video.size, mostBytes)

    const smaller = await encodeFilm(film, bitsPerSec, progress)

    video = smaller.size < video.size ? smaller : video
  }

  return video
}

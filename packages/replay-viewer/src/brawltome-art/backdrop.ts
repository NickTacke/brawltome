// the art a level animates over its background picture: under the level, in the layer the camera never moves

import type { Matrix } from '@brawltome/replay-core'
import { multiply } from '@brawltome/replay-core'
import type { ArtFetch } from './art-options'
import { backdropFrameAt, TICK_MS } from './backdrop-clock'
import type { BackdropElement, BackdropFile } from './backdrop-file'
import { drawsAt } from './backdrop-file'
import { imageAt } from './load-image'
import type { StagePiece } from './stage-pieces'
import { loadPieces, releasePieces } from './stage-pieces'

export type Backdrop = {
  sheets: ImageBitmap[]
  elements: BackdropElement[]
  ticksPerStep: number
}

export type LoadedBackdrop = {
  backdrop: Backdrop
  // what is drawn with it in place of the still level's own
  picture: ImageBitmap | undefined
  pieces: StagePiece[] | undefined
}

export function releaseBackdrop(backdrop: Backdrop): void {
  for (const sheet of backdrop.sheets) {
    sheet.close()
  }
}

// allOf is every image, or none: one that fails gives the others back
async function allOf(urls: string[], get: ArtFetch, signal: AbortSignal): Promise<ImageBitmap[]> {
  const settled = await Promise.allSettled(urls.map((url) => imageAt(url, get, signal)))
  const images = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  const failed = settled.find((result) => result.status === 'rejected')

  if (failed) {
    images.forEach((image) => image.close())
    throw failed.reason
  }

  return images
}

// loadBackdrop loads all of it, or rejects: a level is animated whole or not at all
export async function loadBackdrop(
  file: BackdropFile,
  stepMs: number,
  get: ArtFetch,
  signal: AbortSignal,
): Promise<LoadedBackdrop> {
  const { sheetUrls, pictureUrl, art, elements } = file
  const images = await allOf(pictureUrl ? [...sheetUrls, pictureUrl] : sheetUrls, get, signal)
  const loaded = art ? await loadPieces(art.mapPieces, art, get, signal) : undefined

  if (signal.aborted || (loaded && loaded.missing.length > 0)) {
    images.forEach((image) => image.close())
    releasePieces(loaded?.pieces ?? [])
    signal.throwIfAborted()

    throw new Error(`load animated background: no ${loaded?.missing.join(', ')}`)
  }

  return {
    backdrop: { sheets: images.slice(0, sheetUrls.length), elements, ticksPerStep: stepMs / TICK_MS },
    picture: images[sheetUrls.length],
    pieces: loaded?.pieces,
  }
}

function drawElement(
  ctx: CanvasRenderingContext2D,
  sheets: ImageBitmap[],
  element: BackdropElement,
  frame: number,
  pictureToCanvas: Matrix,
): void {
  const elementToCanvas = multiply(pictureToCanvas, element.matrix)

  for (const { piece, matrix, opacity } of drawsAt(element.frames, frame)) {
    const [sheet, sx, sy, sw, sh, x, y, w, h] = piece

    ctx.setTransform(...multiply(elementToCanvas, matrix))
    ctx.globalAlpha = opacity
    ctx.drawImage(sheets[sheet], sx, sy, sw, sh, x, y, w, h)
  }
}

// a page that draws the stage itself may leave the step out, and then it stands as the match starts
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  { sheets, elements, ticksPerStep }: Backdrop,
  pictureToCanvas: Matrix,
  step: number,
): void {
  const tick = Number.isFinite(step) ? step * ticksPerStep : 0

  ctx.save()

  for (const element of elements) {
    const frame = backdropFrameAt(tick, element)

    if (frame !== undefined) {
      drawElement(ctx, sheets, element, frame, pictureToCanvas)
    }
  }

  ctx.restore()
}

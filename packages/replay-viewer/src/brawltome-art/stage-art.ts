// the level a match is played on: the background the camera never moves, and the map's platform art in level units.
// the manifest names the map file, which says where each piece goes and which image in the art store draws it

import { backgroundToCanvas } from '@brawltome/replay-core'
import type { StageDrawing } from '../art-adapter'
import type { ArtFetch } from './art-options'
import type { Backdrop } from './backdrop'
import { drawBackdrop } from './backdrop'
import type { BackdropSource } from './backdrop-file'
import { imageAt } from './load-image'
import { isNumber, isRecord } from './shape'
import type { StagePiece } from './stage-pieces'
import { drawPiece, loadPieces, movementsIn, piecesIn, releasePieces } from './stage-pieces'

// what the stage needs of a loaded match: where its files are, and the two the level is drawn from
export type StageSource = {
  // takes a path in the manifest to its url in the art store, and throws for one that leaves the store
  assetUrl: (path: string) => string
  mapPath: string
  // the manifest's own; without it the map file's is drawn
  background: StageBackground | undefined
  // the length of a step of the match, which the platforms move by
  stepMs: number
}

type StageBackground = { asset: string; width: number; height: number }

export type StageArt = {
  background: { image: ImageBitmap; width: number; height: number } | undefined
  pieces: StagePiece[]
  // the images that failed to load, which the level is drawn without
  missing: string[]
  // what the map file animates over the background, which is loaded apart from the level
  animated?: BackdropSource
}

export const noStageArt: StageArt = { background: undefined, pieces: [], missing: [] }

// releaseStageArt gives a level's images back; the level is never drawn again
export function releaseStageArt(stage: StageArt): void {
  stage.background?.image.close()
  releasePieces(stage.pieces)
}

export const isStageDrawn = (stage: StageArt) => stage.background !== undefined || stage.pieces.length > 0

function backgroundIn(map: unknown): StageBackground | undefined {
  const background = isRecord(map) ? map.background : undefined

  if (!isRecord(background)) {
    return undefined
  }

  const { asset, width, height } = background

  return typeof asset === 'string' && isNumber(width) && isNumber(height) ? { asset, width, height } : undefined
}

async function backgroundOf(
  source: StageSource,
  background: StageBackground | undefined,
  get: ArtFetch,
  signal: AbortSignal,
): Promise<StageArt['background']> {
  if (!background) {
    return undefined
  }

  // a background that fails leaves the level without one, as a piece that fails leaves it without that piece
  try {
    const image = await imageAt(source.assetUrl(background.asset), get, signal)

    return { image, width: background.width, height: background.height }
  } catch {
    return undefined
  }
}

// pathsIn is the images a map file names, by the name it has for each
function pathsIn(artAssets: unknown): Record<string, string> {
  const named = Object.entries(isRecord(artAssets) ? artAssets : {})

  return Object.fromEntries(named.filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

async function readMapFile(source: StageSource, get: ArtFetch, signal: AbortSignal): Promise<unknown> {
  const url = source.assetUrl(source.mapPath)
  const response = await get(url, { signal })

  if (!response.ok) {
    throw new Error(`load map file ${url}: HTTP ${response.status}`)
  }

  return response.json()
}

// loadStageArt reads the match's map file and loads every image the level draws with
export async function loadStageArt(source: StageSource, get: ArtFetch, signal: AbortSignal): Promise<StageArt> {
  const map = await readMapFile(source, get, signal)

  signal.throwIfAborted()

  const { layout, artAssets, backdrop } = isRecord(map) ? map : {}
  const { art, movements } = isRecord(layout) ? layout : {}
  const pieceSource = { assetUrl: source.assetUrl, assets: pathsIn(artAssets) }
  const wanted = source.background ?? backgroundIn(map)

  const [background, { pieces, missing }] = await Promise.all([
    backgroundOf(source, wanted, get, signal),
    loadPieces(piecesIn(art, movementsIn(movements, source.stepMs)), pieceSource, get, signal),
  ])

  // an image that was aborted counts as one that failed, so the signal is what says the level is no longer wanted
  if (signal.aborted) {
    releaseStageArt({ background, pieces, missing })
    signal.throwIfAborted()
  }

  if (wanted && !background) {
    missing.push(wanted.asset)
  }

  if (backdrop === undefined || backdrop === null) {
    return { background, pieces, missing }
  }

  return { background, pieces, missing, animated: { ...pieceSource, backdrop, movements, stepMs: source.stepMs } }
}

// the background sits under the level in a layer the camera never moves, so it is placed in the canvas's own pixels,
// at the size the manifest gives it: the matrix above it is built from that size, not the image's own. what the level
// animates over it is in the same layer and the same units
export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  stage: StageArt,
  frame: StageDrawing,
  backdrop?: Backdrop,
): void {
  if (!stage.background) {
    return
  }

  const { image, width, height } = stage.background
  const pictureToCanvas = backgroundToCanvas({ width, height }, frame.width, frame.height)

  ctx.setTransform(...pictureToCanvas)
  ctx.drawImage(backdrop?.picture ?? image, 0, 0, width, height)

  if (backdrop) {
    drawBackdrop(ctx, backdrop, pictureToCanvas, frame.step)
  }
}

// the platforms and what else the camera moves. a backdrop can bring its own, and is only for a level that has a
// background
export function drawStagePieces(
  ctx: CanvasRenderingContext2D,
  stage: StageArt,
  frame: StageDrawing,
  backdrop?: Backdrop,
): void {
  const pieces = (stage.background ? backdrop?.pieces : undefined) ?? stage.pieces

  ctx.setTransform(...frame.levelToCanvas)

  for (const piece of pieces) {
    drawPiece(ctx, piece, frame.step)
  }
}

// the whole level at once, for a picture nothing goes between
export function drawStageArt(
  ctx: CanvasRenderingContext2D,
  stage: StageArt,
  frame: StageDrawing,
  backdrop?: Backdrop,
): void {
  drawStageBackground(ctx, stage, frame, backdrop)
  drawStagePieces(ctx, stage, frame, backdrop)
}

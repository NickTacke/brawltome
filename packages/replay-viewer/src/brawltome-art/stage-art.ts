// the level a match is played on: the background the camera never moves, and the map's platform art in level units.
// the manifest names the map file, which says where each piece goes and which image in the art store draws it

import { backgroundToCanvas } from '@brawltome/replay-core'
import type { StageDrawing } from '../art-adapter'
import type { ArtFetch } from './art-options'
import type { Backdrop } from './backdrop'
import { drawBackdrop, releaseBackdrop } from './backdrop'
import type { BackdropFile } from './backdrop-file'
import { backdropIn } from './backdrop-file'
import { imageAt } from './load-image'
import { isNumber, isRecord } from './shape'
import type { StagePiece } from './stage-pieces'
import { drawPiece, loadPieces, piecesIn, releasePieces } from './stage-pieces'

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
  // the art the map file animates over the background, for animateStage to load
  animated?: BackdropFile
  // that art once it is there; the background and the pieces are then the ones that go with it
  backdrop?: Backdrop
}

export const noStageArt: StageArt = { background: undefined, pieces: [], missing: [] }

// releaseStageArt gives a level's images back; the level is never drawn again
export function releaseStageArt(stage: StageArt): void {
  stage.background?.image.close()
  releasePieces(stage.pieces)

  if (stage.backdrop) {
    releaseBackdrop(stage.backdrop)
  }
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
    loadPieces(piecesIn(art, movements, source.stepMs), pieceSource, get, signal),
  ])

  // an image that was aborted counts as one that failed, so the signal is what says the level is no longer wanted
  signal.throwIfAborted()

  if (wanted && !background) {
    missing.push(wanted.asset)
  }

  const animated = backdropIn(backdrop, { ...pieceSource, movements, stepMs: source.stepMs })

  return { background, pieces, missing, ...(animated ? { animated } : {}) }
}

// the background sits under the level in a layer the camera never moves, so it is placed in the canvas's own pixels,
// at the size the manifest gives it: the matrix above it is built from that size, not the image's own. what the level
// animates over it is in the same layer and the same units
export function drawStageBackground(ctx: CanvasRenderingContext2D, stage: StageArt, frame: StageDrawing): void {
  if (!stage.background) {
    return
  }

  const pictureToCanvas = backgroundToCanvas(stage.background, frame.width, frame.height)

  ctx.setTransform(...pictureToCanvas)
  ctx.drawImage(stage.background.image, 0, 0, stage.background.width, stage.background.height)

  if (stage.backdrop) {
    drawBackdrop(ctx, stage.backdrop, pictureToCanvas, frame.step)
  }
}

// the platforms and what else the camera moves
export function drawStagePieces(ctx: CanvasRenderingContext2D, stage: StageArt, frame: StageDrawing): void {
  ctx.setTransform(...frame.levelToCanvas)

  for (const piece of stage.pieces) {
    drawPiece(ctx, piece, frame.step)
  }
}

// the whole level at once, for a picture nothing goes between
export function drawStageArt(ctx: CanvasRenderingContext2D, stage: StageArt, frame: StageDrawing): void {
  drawStageBackground(ctx, stage, frame)
  drawStagePieces(ctx, stage, frame)
}

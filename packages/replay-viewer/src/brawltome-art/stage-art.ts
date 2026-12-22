// the level a match is played on: the background the camera never moves, and the map's platform art in level units.
// the manifest names the map file, which says where each piece goes and which image in the art store draws it

import { mapArtUrl } from '@brawltome/replay-art'
import { backgroundToCanvas } from '@brawltome/replay-core'
import type { StageDrawing } from '../art-adapter'
import type { ArtFetch } from './art-options'
import type { Movement } from './stage-movement'
import { movementOf, moveWithPlatform } from './stage-movement'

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

// a piece of platform art: where its top left goes, its drawn size and its turn in degrees about that corner. one of a
// platform that moves is where the match starts it
type MapPiece = {
  file: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  movement?: Movement
}

type StagePiece = Omit<MapPiece, 'file'> & { image: ImageBitmap }

export type StageArt = {
  background: { image: ImageBitmap; width: number; height: number } | undefined
  pieces: StagePiece[]
  // the images that failed to load, which the level is drawn without
  missing: string[]
}

export const noStageArt: StageArt = { background: undefined, pieces: [], missing: [] }

// releaseStageArt gives a level's images back; the level is never drawn again
export function releaseStageArt(stage: StageArt): void {
  stage.background?.image.close()

  for (const image of new Set(stage.pieces.map((piece) => piece.image))) {
    image.close()
  }
}

export const isStageDrawn = (stage: StageArt) => stage.background !== undefined || stage.pieces.length > 0

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

// the map file comes off the network, so a piece that isn't the shape the format promises is left out rather than
// drawn somewhere wrong
function mapPieceOf(value: unknown, movements: Array<Movement | undefined>): MapPiece | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const { file, x, y, width, height, rotation, movement } = value

  if (typeof file !== 'string' || !isNumber(x) || !isNumber(y)) {
    return undefined
  }

  if (!isNumber(width) || !isNumber(height) || !isNumber(rotation)) {
    return undefined
  }

  const piece = { file, x, y, width, height, rotation }
  const moves = isNumber(movement) ? movements[movement] : undefined

  return moves ? { ...piece, movement: moves } : piece
}

function mapPiecesOf(map: unknown, stepMs: number): MapPiece[] {
  const layout = isRecord(map) ? map.layout : undefined

  if (!isRecord(layout) || !Array.isArray(layout.art)) {
    return []
  }

  const listed: unknown[] = Array.isArray(layout.movements) ? layout.movements : []
  const movements = listed.map((movement) => movementOf(movement, stepMs))

  return layout.art.flatMap((piece: unknown) => mapPieceOf(piece, movements) ?? [])
}

function artAssetsOf(map: unknown): Record<string, string> {
  const assets = isRecord(map) ? map.artAssets : undefined
  const named: Record<string, string> = {}

  if (!isRecord(assets)) {
    return named
  }

  for (const [file, asset] of Object.entries(assets)) {
    if (typeof asset === 'string') {
      named[file] = asset
    }
  }

  return named
}

export async function imageAt(url: string, get: ArtFetch, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await get(url, { signal })

  if (!response.ok) {
    throw new Error(`load stage art ${url}: HTTP ${response.status}`)
  }

  const image = await createImageBitmap(await response.blob())

  if (signal.aborted) {
    image.close()
  }

  signal.throwIfAborted()

  return image
}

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

// urlsOf is where each piece's image lives, one entry per file however many pieces draw it. a file the export left
// out, or one that resolves outside the art store, has none and its pieces aren't drawn
function urlsOf(source: StageSource, pieces: MapPiece[], assets: Record<string, string>): Map<string, string> {
  const urls = new Map<string, string>()

  for (const piece of pieces) {
    try {
      const url = mapArtUrl(source, { artAssets: assets }, piece.file)

      if (url !== null) {
        urls.set(piece.file, url)
      }
    } catch {
      // a path that leaves the art store is not ours to fetch
    }
  }

  return urls
}

// an image that fails is skipped, so one missing platform doesn't cost the whole level
async function imagesOf(urls: Map<string, string>, get: ArtFetch, signal: AbortSignal) {
  const files = [...urls.keys()]
  const loaded = await Promise.allSettled(files.map((file) => imageAt(urls.get(file) ?? '', get, signal)))
  const images = new Map<string, ImageBitmap>()

  files.forEach((file, index) => {
    const result = loaded[index]

    if (result.status === 'fulfilled') {
      images.set(file, result.value)
    }
  })

  return images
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

  const mapPieces = mapPiecesOf(map, source.stepMs)
  const urls = urlsOf(source, mapPieces, artAssetsOf(map))
  const wanted = source.background ?? backgroundIn(map)

  const [background, images] = await Promise.all([
    backgroundOf(source, wanted, get, signal),
    imagesOf(urls, get, signal),
  ])

  // an image that was aborted counts as one that failed, so the signal is what says the level is no longer wanted
  signal.throwIfAborted()

  const pieces = mapPieces.flatMap(({ file, ...piece }) => {
    const image = images.get(file)

    return image ? [{ ...piece, image }] : []
  })

  const missing = [...urls].flatMap(([file, url]) => (images.has(file) ? [] : [url]))

  if (wanted && !background) {
    missing.push(wanted.asset)
  }

  return { background, pieces, missing }
}

// a piece is drawn from its top left and turned about that corner. a negative width or height mirrors it, and the
// canvas leaves a negative drawing size unmirrored, so the piece is flipped by its sign and drawn at its plain size.
// the flip comes before the turn, as the game scales a piece and then turns it
function drawPiece(ctx: CanvasRenderingContext2D, piece: StagePiece, step: number): void {
  ctx.save()

  if (piece.movement) {
    moveWithPlatform(ctx, piece.movement, step)
  }

  ctx.translate(piece.x, piece.y)
  ctx.rotate((piece.rotation * Math.PI) / 180)
  ctx.scale(piece.width < 0 ? -1 : 1, piece.height < 0 ? -1 : 1)
  ctx.drawImage(piece.image, 0, 0, Math.abs(piece.width), Math.abs(piece.height))
  ctx.restore()
}

// the background sits under the level in a layer the camera never moves, so it is placed in the canvas's own pixels,
// at the size the manifest gives it: the matrix above it is built from that size, not the image's own
export function drawStageArt(ctx: CanvasRenderingContext2D, stage: StageArt, frame: StageDrawing): void {
  if (stage.background) {
    ctx.setTransform(...backgroundToCanvas(stage.background, frame.width, frame.height))
    ctx.drawImage(stage.background.image, 0, 0, stage.background.width, stage.background.height)
  }

  ctx.setTransform(...frame.levelToCanvas)

  for (const piece of stage.pieces) {
    drawPiece(ctx, piece, frame.step)
  }
}

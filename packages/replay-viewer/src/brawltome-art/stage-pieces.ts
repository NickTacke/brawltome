// the platform art of a level: the pieces a map file places, and the images they are drawn from

import { mapArtUrl } from '@brawltome/replay-art'
import type { ArtFetch } from './art-options'
import { imageAt } from './load-image'
import { isNumber, isRecord } from './shape'
import type { Movement } from './stage-movement'
import { movementOf, moveWithPlatform } from './stage-movement'

// a piece of platform art: where its top left goes, its drawn size and its turn in degrees about that corner. one of a
// platform that moves is where the match starts it
export type MapPiece = {
  file: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  movement?: Movement
}

export type StagePiece = Omit<MapPiece, 'file'> & { image: ImageBitmap }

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

// piecesIn is what a map file lists as platform art, each piece with the movement of its platform
export function piecesIn(art: unknown, listedMovements: unknown, stepMs: number): MapPiece[] {
  if (!Array.isArray(art)) {
    return []
  }

  const listed: unknown[] = Array.isArray(listedMovements) ? listedMovements : []
  const movements = listed.map((movement) => movementOf(movement, stepMs))

  return art.flatMap((piece: unknown) => mapPieceOf(piece, movements) ?? [])
}

type AssetUrl = (path: string) => string

// urlsOf is where each piece's image lives, one entry per file however many pieces draw it. a file the export left
// out, or one that resolves outside the art store, has none and its pieces aren't drawn
function urlsOf(assetUrl: AssetUrl, pieces: MapPiece[], assets: Record<string, string>): Map<string, string> {
  const urls = new Map<string, string>()

  for (const piece of pieces) {
    try {
      const url = mapArtUrl({ assetUrl }, { artAssets: assets }, piece.file)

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

export type LoadedPieces = {
  pieces: StagePiece[]
  // the images that failed to load, whose pieces aren't drawn
  missing: string[]
}

type PieceSource = { assetUrl: AssetUrl; assets: Record<string, string> }

export async function loadPieces(
  mapPieces: MapPiece[],
  { assetUrl, assets }: PieceSource,
  get: ArtFetch,
  signal: AbortSignal,
): Promise<LoadedPieces> {
  const urls = urlsOf(assetUrl, mapPieces, assets)
  const images = await imagesOf(urls, get, signal)

  const pieces = mapPieces.flatMap(({ file, ...piece }) => {
    const image = images.get(file)

    return image ? [{ ...piece, image }] : []
  })

  return { pieces, missing: [...urls].flatMap(([file, url]) => (images.has(file) ? [] : [url])) }
}

// releasePieces gives the images of pieces back, each once however many pieces draw it
export function releasePieces(pieces: StagePiece[]): void {
  for (const image of new Set(pieces.map((piece) => piece.image))) {
    image.close()
  }
}

// a piece is drawn from its top left and turned about that corner. a negative width or height mirrors it, and the
// canvas leaves a negative drawing size unmirrored, so the piece is flipped by its sign and drawn at its plain size.
// the flip comes before the turn, as the game scales a piece and then turns it
export function drawPiece(ctx: CanvasRenderingContext2D, piece: StagePiece, step: number): void {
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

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

// a movement of the list that isn't one has no place in it
export type Movements = Array<Movement | undefined>

export function movementsIn(listed: unknown, stepMs: number): Movements {
  return Array.isArray(listed) ? listed.map((movement: unknown) => movementOf(movement, stepMs)) : []
}

// mapPieceOf is none for what isn't the shape the format promises. a piece whose movement isn't one stays put
export function mapPieceOf(value: unknown, movements: Movements): MapPiece | undefined {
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

// piecesIn is what a map file lists as platform art, each piece with the movement of its platform. the file comes off
// the network, so a piece that isn't one is left out rather than drawn somewhere wrong
export function piecesIn(art: unknown, movements: Movements): MapPiece[] {
  return Array.isArray(art) ? art.flatMap((piece: unknown) => mapPieceOf(piece, movements) ?? []) : []
}

// where images are: the store's address for a path, and the path of each image the map file names
export type PieceSource = { assetUrl: (path: string) => string; assets: Record<string, string> }

// pieceUrl is where a piece's image lives, or null for one the export left out. it throws for a path that leaves the
// art store
export const pieceUrl = ({ assetUrl, assets }: PieceSource, piece: MapPiece): string | null =>
  mapArtUrl({ assetUrl }, { artAssets: assets }, piece.file)

// urlsOf is where each piece's image lives, one entry per file however many pieces draw it. a file the export left
// out, or one that resolves outside the art store, has none and its pieces aren't drawn
function urlsOf(source: PieceSource, pieces: MapPiece[]): Map<string, string> {
  const urls = new Map<string, string>()

  for (const piece of pieces) {
    try {
      const url = pieceUrl(source, piece)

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

export async function loadPieces(
  mapPieces: MapPiece[],
  source: PieceSource,
  get: ArtFetch,
  signal: AbortSignal,
): Promise<LoadedPieces> {
  const urls = urlsOf(source, mapPieces)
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

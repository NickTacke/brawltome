// the art a level animates over its background, as the map file has it (Backdrop in brawlhalla-anims' src/format.ts)

import type { Matrix } from '@brawltome/replay-core'
import type { BackdropRound } from './backdrop-clock'
import { isNumber, isRecord } from './shape'
import type { MapPiece } from './stage-pieces'
import { piecesIn } from './stage-pieces'

// [sheet, sx, sy, sw, sh, x, y, w, h]: the sheet a piece is on, its rectangle there in pixels, and the rectangle it
// covers in its own units
export type BackdropPiece = [number, number, number, number, number, number, number, number, number]

export type BackdropDraw = { piece: BackdropPiece; matrix: Matrix; opacity: number }

// one animation at its place: what each of its frames draws, bottom first, and the matrix from its units to the
// background's
export type BackdropElement = BackdropRound & { frames: BackdropDraw[][]; matrix: Matrix }

export type BackdropFile = {
  sheetUrls: string[]
  // bottom first
  elements: BackdropElement[]
  // the image that takes the background's place, without the art that is animated here
  pictureUrl: string | undefined
  // the platform art that takes the place of the level's
  art: { mapPieces: MapPiece[]; assetUrl: (path: string) => string; assets: Record<string, string> } | undefined
}

export type BackdropContext = {
  assetUrl: (path: string) => string
  // the images the map file names, by the name it has for each
  assets: Record<string, string>
  movements: unknown
  stepMs: number
}

const AS_IS: Matrix = [1, 0, 0, 1, 0, 0]

const isWhole = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0

const isNumbers = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every(isNumber)

const isMatrix = (value: unknown): value is Matrix => isNumbers(value, 6)

const isPiece = (value: unknown, sheetCount: number): value is BackdropPiece =>
  isNumbers(value, 9) && isWhole(value[0]) && value[0] < sheetCount

// thrown for what isn't the shape the format promises, and caught in backdropIn
function refuse(what: string): never {
  throw new Error(`read backdrop: ${what}`)
}

const listOf = (value: unknown, what: string): unknown[] => (Array.isArray(value) ? value : refuse(what))

// a draw is [piece], [piece, ...matrix] or [piece, ...matrix, opacity]
function drawOf(value: unknown, pieces: BackdropPiece[]): BackdropDraw {
  const [index, ...rest] = listOf(value, 'a draw')
  const piece = isWhole(index) ? pieces[index] : undefined
  const matrix = rest.length === 0 ? AS_IS : rest.slice(0, 6)
  const opacity = rest.length > 6 ? rest[6] : 1

  return piece && isMatrix(matrix) && isNumber(opacity) ? { piece, matrix, opacity } : refuse('a draw')
}

// framesOf spreads an animation's listed frames over all of them: one that isn't listed shows what the one before does
function framesOf(value: unknown, pieces: BackdropPiece[]): BackdropDraw[][] {
  const { frameCount, frames } = isRecord(value) ? value : {}

  if (!isWhole(frameCount) || frameCount === 0) {
    return refuse('a frame count')
  }

  const listed = new Map<unknown, BackdropDraw[]>()

  for (const frame of listOf(frames, 'frames')) {
    const [at, ...draws] = listOf(frame, 'a frame')

    listed.set(
      at,
      draws.map((draw) => drawOf(draw, pieces)),
    )
  }

  let shown = listed.get(0) ?? refuse('a first frame')

  return Array.from({ length: frameCount }, (_, frame) => {
    shown = listed.get(frame) ?? shown

    return shown
  })
}

function elementOf(value: unknown, animations: BackdropDraw[][][]): BackdropElement {
  const { animation, matrix, startFrame = 0, plays = 0 } = isRecord(value) ? value : {}
  const frames = isWhole(animation) ? animations[animation] : undefined

  if (!frames || !isMatrix(matrix) || !isWhole(startFrame) || !isWhole(plays) || startFrame >= frames.length) {
    return refuse('an element')
  }

  return { frames, matrix, frameCount: frames.length, startFrame, plays }
}

function readBackdrop(backdrop: Record<string, unknown>, context: BackdropContext): BackdropFile {
  const { assetUrl, assets } = context

  const urlOf = (name: unknown) =>
    typeof name === 'string' && Object.hasOwn(assets, name) ? assetUrl(assets[name]) : refuse('an image name')

  const sheetUrls = listOf(backdrop.sheets, 'sheets').map(urlOf)

  const pieces = listOf(backdrop.pieces, 'pieces').map((piece) =>
    isPiece(piece, sheetUrls.length) ? piece : refuse('a piece'),
  )

  const animations = listOf(backdrop.animations, 'animations').map((animation) => framesOf(animation, pieces))
  const mapPieces = piecesIn(backdrop.art, context.movements, context.stepMs)

  return {
    sheetUrls,
    elements: listOf(backdrop.elements, 'elements').map((element) => elementOf(element, animations)),
    pictureUrl: backdrop.picture === undefined ? undefined : urlOf(backdrop.picture),
    art: mapPieces.length > 0 ? { mapPieces, assetUrl, assets } : undefined,
  }
}

// backdropIn is none for a map file without one. the file comes off the network, so one that isn't the shape the
// format promises, or that names an image outside the art store, is none too: the still picture is right on its own,
// and part of the art over it wouldn't be
export function backdropIn(backdrop: unknown, context: BackdropContext): BackdropFile | undefined {
  if (!isRecord(backdrop)) {
    return undefined
  }

  try {
    return readBackdrop(backdrop, context)
  } catch {
    return undefined
  }
}

// the art a level animates over its background, as the map file has it (Backdrop in brawlhalla-anims' src/format.ts)

import type { Matrix } from '@brawltome/replay-core'
import type { BackdropRound } from './backdrop-clock'
import { isNumber, isRecord } from './shape'
import type { MapPiece, Movements, PieceSource } from './stage-pieces'
import { mapPieceOf, movementsIn, pieceUrl } from './stage-pieces'

// [sheet, sx, sy, sw, sh, x, y, w, h]: the sheet a piece is on, its rectangle there in pixels, and the rectangle it
// covers in its own units
export type BackdropPiece = [number, number, number, number, number, number, number, number, number]

export type BackdropDraw = { piece: BackdropPiece; matrix: Matrix; opacity: number }

// what an animation draws, bottom first, from this frame on
export type BackdropFrame = { from: number; draws: BackdropDraw[] }

// one animation at its place: the frames that show something else than the one before, in order, and the matrix from
// its units to the background's
export type BackdropElement = BackdropRound & { frames: BackdropFrame[]; matrix: Matrix }

export type BackdropFile = {
  sheetUrls: string[]
  // bottom first
  elements: BackdropElement[]
  // the image that takes the background's place, without the art that is animated here
  pictureUrl: string | undefined
  // the platform art that takes the place of the level's, where it has some of its own
  art: (PieceSource & { mapPieces: MapPiece[] }) | undefined
}

export type BackdropContext = PieceSource & {
  // the level's own, which its platform art names too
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

// a canvas ignores an opacity past these, and would draw with the one before it
const isOpacity = (value: unknown): value is number => isNumber(value) && value >= 0 && value <= 1

const listOf = (value: unknown, what: string): unknown[] => (Array.isArray(value) ? value : refuse(what))

// a draw is [piece], [piece, ...matrix] or [piece, ...matrix, opacity]
function drawOf(value: unknown, pieces: BackdropPiece[]): BackdropDraw {
  const [index, ...rest] = listOf(value, 'a draw')
  const piece = isWhole(index) ? pieces[index] : undefined
  const matrix = rest.length === 0 ? AS_IS : rest.slice(0, 6)
  const opacity = rest.length > 6 ? rest[6] : 1

  return piece && isMatrix(matrix) && isOpacity(opacity) ? { piece, matrix, opacity } : refuse('a draw')
}

type BackdropAnimation = Pick<BackdropElement, 'frameCount' | 'frames'>

function frameOf(value: unknown, pieces: BackdropPiece[]): BackdropFrame {
  const [from, ...draws] = listOf(value, 'a frame')

  return isWhole(from) ? { from, draws: draws.map((draw) => drawOf(draw, pieces)) } : refuse('a frame')
}

function animationOf(value: unknown, pieces: BackdropPiece[]): BackdropAnimation {
  const { frameCount, frames: listed } = isRecord(value) ? value : {}
  const frames = listOf(listed, 'frames').map((frame) => frameOf(frame, pieces))
  const lastListed = frames.at(-1)?.from
  const isInOrder = frames.every(({ from }, index) => (index === 0 ? from === 0 : from > frames[index - 1].from))

  if (!isWhole(frameCount) || lastListed === undefined || !isInOrder || lastListed >= frameCount) {
    return refuse('an animation')
  }

  return { frameCount, frames }
}

// drawsAt is what an animation draws at a frame: what the last one listed up to there does
export function drawsAt(frames: BackdropFrame[], frame: number): BackdropDraw[] {
  let first = 0
  let last = frames.length - 1

  while (first < last) {
    const middle = Math.ceil((first + last) / 2)

    if (frames[middle].from <= frame) {
      first = middle
    } else {
      last = middle - 1
    }
  }

  return frames[first].draws
}

function elementOf(value: unknown, animations: BackdropAnimation[]): BackdropElement {
  const { animation: index, matrix, startFrame = 0, plays = 0 } = isRecord(value) ? value : {}
  const animation = isWhole(index) ? animations[index] : undefined

  if (!animation || !isMatrix(matrix) || !isWhole(startFrame) || !isWhole(plays)) {
    return refuse('an element')
  }

  return startFrame < animation.frameCount ? { ...animation, matrix, startFrame, plays } : refuse('a start frame')
}

// the level's own pieces do without one that is broken. these take the place of whole ones, so a level never swaps
// good platforms for what is left of them
function platformOf(value: unknown, movements: Movements, source: PieceSource): MapPiece {
  const piece = mapPieceOf(value, movements) ?? refuse('a piece of platform art')
  const isMovementLost = isRecord(value) && value.movement !== undefined && !piece.movement

  if (isMovementLost) {
    return refuse('the movement of a platform')
  }

  // throws for an image outside the art store
  pieceUrl(source, piece)

  return piece
}

function platformsIn(backdrop: Record<string, unknown>, context: BackdropContext): BackdropFile['art'] {
  if (backdrop.art === undefined) {
    return undefined
  }

  const { assetUrl, assets, stepMs } = context
  const movements = movementsIn(backdrop.movements ?? context.movements, stepMs)
  const mapPieces = listOf(backdrop.art, 'platform art').map((piece) => platformOf(piece, movements, context))

  return { mapPieces, assetUrl, assets }
}

function readBackdrop(backdrop: Record<string, unknown>, context: BackdropContext): BackdropFile {
  const { assetUrl, assets } = context

  const urlOf = (name: unknown) =>
    typeof name === 'string' && Object.hasOwn(assets, name) ? assetUrl(assets[name]) : refuse('an image name')

  const sheetUrls = listOf(backdrop.sheets, 'sheets').map(urlOf)

  const pieces = listOf(backdrop.pieces, 'pieces').map((piece) =>
    isPiece(piece, sheetUrls.length) ? piece : refuse('a piece'),
  )

  const animations = listOf(backdrop.animations, 'animations').map((animation) => animationOf(animation, pieces))

  return {
    sheetUrls,
    elements: listOf(backdrop.elements, 'elements').map((element) => elementOf(element, animations)),
    pictureUrl: backdrop.picture === undefined ? undefined : urlOf(backdrop.picture),
    art: platformsIn(backdrop, context),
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

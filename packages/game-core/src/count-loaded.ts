import type { OnPiece } from './game-files'
import { readHeader } from './saved-memory'

function joined(before: Uint8Array, piece: Uint8Array): Uint8Array<ArrayBuffer> {
  const both = new Uint8Array(before.length + piece.length)

  both.set(before)
  both.set(piece, before.length)

  return both
}

// takes the pieces of save.bin, which is nearly all there is to load, and tells of every whole percent
export function countLoaded(onLoaded: (percent: number) => void): OnPiece {
  let start = new Uint8Array(0)
  let wholeBytes: number | undefined
  let bytes = 0
  let told = 0

  return (piece) => {
    bytes += piece.length

    if (wholeBytes === undefined) {
      start = joined(start, piece)
      wholeBytes = readHeader(start.buffer)?.wholeBytes
    }

    const percent = wholeBytes === undefined ? 0 : Math.floor((100 * bytes) / wholeBytes)

    if (percent > told) {
      told = percent
      onLoaded(percent)
    }
  }
}

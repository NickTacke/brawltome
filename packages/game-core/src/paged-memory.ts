// a started game's memory is 1.4 GB, but play reads only a small part of it. that part comes in first, and what
// turns out missing is taken from the rest of the save, or fetched as a piece, at the moment the game needs it. so play
// is always exact
import type { BlockMap } from './block-map'
import { BLOCK_BYTES, createBlockMap, PAGE_BYTES } from './block-map'
import { PIECE_BYTES } from './game-files'
import type { Pack } from './pack'
import type { PackReader } from './pack-reader'

export type FetchPiece = (piece: number) => Uint8Array

type Placed = { address: number; bytes: Uint8Array }

// where the next block starts, from an offset, that is missing or that isn't
function nextOffset(map: BlockMap, address: number, own: Uint8Array, from: number, isMissing: boolean): number {
  let offset = from

  while (offset < own.length && map.isMissing(address + offset) !== isMissing) {
    offset += BLOCK_BYTES
  }

  return Math.min(offset, own.length)
}

// a block that is there may have changed since, so only the missing ones are written
function placeMissing(map: BlockMap, address: number, own: Uint8Array, onPlaced: (placed: Placed) => void): void {
  let from = nextOffset(map, address, own, 0, true)

  while (from < own.length) {
    const to = nextOffset(map, address, own, from, false)
    const placed = { address: address + from, bytes: own.subarray(from, to) }

    map.bytes().set(placed.bytes, placed.address)
    onPlaced(placed)
    from = nextOffset(map, address, own, to, true)
  }

  map.markPresent(address, own.length)
}

function placeWhole(map: BlockMap, pack: Pack, isNew: boolean): void {
  const all = map.bytes()
  let from = 0

  for (const [address, length] of pack.runs) {
    all.set(pack.bytes.subarray(from, from + length), address)
    map.markPresent(address, length)
    from += length
  }

  for (const [address, length] of pack.emptyRuns) {
    if (!isNew) {
      all.fill(0, address, address + length)
    }

    map.markPresent(address, length)
  }
}

export function createPagedMemory(memory: WebAssembly.Memory, packs: Pack[], fetchPiece: FetchPiece) {
  const sizeBytes = packs[0].pages * PAGE_BYTES
  const map = createBlockMap(memory, sizeBytes)
  // what a start over puts back next to the packs
  const fetched: Placed[] = []
  let rest: PackReader | undefined

  const takePiece = (piece: number) => {
    const address = piece * PIECE_BYTES
    const bytes = fetchPiece(piece)
    const wanted = Math.min(PIECE_BYTES, sizeBytes - address)

    if (bytes.length !== wanted) {
      throw new Error(`piece ${piece} of the saved game is ${bytes.length} of ${wanted} bytes`)
    }

    placeMissing(map, address, bytes, (placed) => fetched.push(placed))
  }

  const takeBlock = (address: number) => {
    const block = rest?.blockAt(address)

    if (block) {
      placeMissing(map, address, block, (placed) => fetched.push(placed))
    } else {
      takePiece(Math.floor(address / PIECE_BYTES))
    }
  }

  return {
    bytes: map.bytes,
    // where a missing block is looked for before a piece is fetched for it. it's never put in its place whole, since
    // that would make every start over several times as long
    useRest: (reader: PackReader) => {
      rest = reader
    },
    // called by the game, from within a step
    miss: (address: number, length: number) => {
      const start = address >>> 0
      const end = Math.min(start + Math.max(length >>> 0, 1), sizeBytes)

      for (let block = start - (start % BLOCK_BYTES); block < end; block += BLOCK_BYTES) {
        if (map.isMissing(block)) {
          takeBlock(block)
        }
      }
    },
    // puts the saved game in its place. isNew for memory that was never used, which is all zeros
    fill: (isNew: boolean) => {
      map.markAllMissing()

      for (const pack of packs) {
        placeWhole(map, pack, isNew)
      }

      for (const { address, bytes } of fetched) {
        map.bytes().set(bytes, address)
        map.markPresent(address, bytes.length)
      }

      // what the game grew by is new to it again
      if (!isNew) {
        map.bytes().fill(0, sizeBytes)
      }
    },
  }
}

export type PagedMemory = ReturnType<typeof createPagedMemory>

// a started game's memory is 1.4 GB, but play reads only a small part of it. that part comes in first, and a piece that
// turns out missing is fetched at the moment the game needs it, so play is always exact
import type { BlockMap } from './block-map'
import { BLOCK_BYTES, createBlockMap, PAGE_BYTES } from './block-map'
import type { Pack } from './pack'

// how much comes in at a miss
const pieceBytes = 16_384

export type FetchPiece = (address: number, length: number) => Uint8Array

type Block = { address: number; bytes: Uint8Array }
type Coming = { pack: Pack; run: number; bytesFrom: number }

// a block that is there may have changed since, so only the missing ones are written
function placeMissing(map: BlockMap, address: number, own: Uint8Array, onPlaced?: (block: Block) => void): void {
  const all = map.bytes()

  for (let offset = 0; offset < own.length; offset += BLOCK_BYTES) {
    if (map.isMissing(address + offset)) {
      const block = { address: address + offset, bytes: own.subarray(offset, offset + BLOCK_BYTES) }

      all.set(block.bytes, block.address)
      onPlaced?.(block)
    }
  }

  map.markPresent(address, own.length)
}

// takes in what is coming until the time is up, and says whether that was all of it
function placeSome(map: BlockMap, coming: Coming, untilMs: number): boolean {
  const { pack } = coming

  while (coming.run < pack.runs.length) {
    if (performance.now() > untilMs) {
      return false
    }

    const [address, length] = pack.runs[coming.run]

    placeMissing(map, address, pack.bytes.subarray(coming.bytesFrom, coming.bytesFrom + length))
    coming.run++
    coming.bytesFrom += length
  }

  // memory nobody wrote to yet is zeros already
  for (const [address, length] of pack.emptyRuns) {
    map.markPresent(address, length)
  }

  return true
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

export function createPagedMemory(memory: WebAssembly.Memory, first: Pack, fetchPiece: FetchPiece) {
  const sizeBytes = first.pages * PAGE_BYTES
  const map = createBlockMap(memory, sizeBytes)
  // what is in, which a start over puts back
  const packs = [first]
  const fetched: Block[] = []
  let coming: Coming | undefined

  return {
    bytes: map.bytes,
    // called by the game, from within a step
    miss: (address: number, length: number) => {
      const start = address >>> 0
      const from = Math.floor(start / pieceBytes) * pieceBytes
      const to = Math.min(Math.ceil((start + (length >>> 0)) / pieceBytes) * pieceBytes, sizeBytes)

      placeMissing(map, from, fetchPiece(from, to - from), (block) => fetched.push(block))
    },
    // the rest of the saved game, which addSome then takes in between steps, for as long as there is time
    add: (pack: Pack) => {
      coming = { pack, run: 0, bytesFrom: 0 }
    },
    addSome: (forMs: number) => {
      if (coming && placeSome(map, coming, performance.now() + forMs)) {
        packs.push(coming.pack)
        coming = undefined
      }
    },
    // puts the saved game in its place. isNew for memory that was never used, which is all zeros
    fill: (isNew: boolean) => {
      // a pack that is half in goes in whole here
      if (coming) {
        packs.push(coming.pack)
        coming = undefined
      }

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

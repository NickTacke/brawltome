// a started game's memory is 1.4 GB, but play reads only a small part of it. that part comes in first, and a piece that
// turns out missing is fetched at the moment the game needs it, so play is always exact
import type { Pack } from './pack'

export const PAGE_BYTES = 65_536
const blockBytes = 64

// the module's own map of what is missing: a byte per block, 1 while it is, in the unused end of its stack
const mapAt = 4_194_304
// everything before this is the module's own data and its stack, which is always whole
const pagedFrom = 270_417_408
// how much comes in at a miss
const pieceBytes = 16_384

export type FetchPiece = (address: number, length: number) => Uint8Array

type Coming = { pack: Pack; run: number; bytesFrom: number }

const flagOf = (address: number) => mapAt + address / blockBytes

export function createPagedMemory(memory: WebAssembly.Memory, first: Pack, fetchPiece: FetchPiece) {
  const sizeBytes = first.pages * PAGE_BYTES
  // the packs that are in, which a start over puts back whole
  const packs = [first]
  // the pieces that were missing, which it puts back too
  const pieces: Array<{ address: number; bytes: Uint8Array }> = []
  let coming: Coming | undefined
  let view = new Uint8Array(memory.buffer)

  // the buffer is another one after the memory has grown
  const bytes = () => {
    if (view.buffer !== memory.buffer) {
      view = new Uint8Array(memory.buffer)
    }

    return view
  }

  const markPresent = (address: number, length: number) => {
    if (address >= pagedFrom) {
      bytes().fill(0, flagOf(address), flagOf(address + length))
    }
  }

  // called by the game, from within a step
  const miss = (address: number, length: number) => {
    const start = address >>> 0
    const from = Math.floor(start / pieceBytes) * pieceBytes
    const to = Math.min(Math.ceil((start + (length >>> 0)) / pieceBytes) * pieceBytes, sizeBytes)
    const piece = fetchPiece(from, to - from)
    const all = bytes()

    for (let at = from; at < to; at += blockBytes) {
      // a block that is there may have changed since
      if (all[flagOf(at)] === 0) {
        continue
      }

      const block = piece.subarray(at - from, at - from + blockBytes)

      all.set(block, at)
      all[flagOf(at)] = 0
      pieces.push({ address: at, bytes: block })
    }
  }

  const placeMissingBlocks = (address: number, own: Uint8Array) => {
    const all = bytes()

    for (let offset = 0; offset < own.length; offset += blockBytes) {
      if (all[flagOf(address + offset)] === 1) {
        all.set(own.subarray(offset, offset + blockBytes), address + offset)
      }
    }

    markPresent(address, own.length)
  }

  // the second pack comes in between steps, for as long as there is time
  const addSome = (forMs: number) => {
    if (!coming) {
      return
    }

    const until = performance.now() + forMs
    const { pack } = coming

    while (coming.run < pack.runs.length) {
      if (performance.now() > until) {
        return
      }

      const [address, length] = pack.runs[coming.run]

      placeMissingBlocks(address, pack.bytes.subarray(coming.bytesFrom, coming.bytesFrom + length))
      coming.run++
      coming.bytesFrom += length
    }

    // memory nobody wrote to yet is zeros already
    for (const [address, length] of pack.emptyRuns) {
      markPresent(address, length)
    }

    packs.push(pack)
    coming = undefined
  }

  const placeWhole = (pack: Pack, isNew: boolean) => {
    const all = bytes()
    let from = 0

    for (const [address, length] of pack.runs) {
      all.set(pack.bytes.subarray(from, from + length), address)
      markPresent(address, length)
      from += length
    }

    for (const [address, length] of pack.emptyRuns) {
      if (!isNew) {
        all.fill(0, address, address + length)
      }

      markPresent(address, length)
    }
  }

  // puts the saved game in its place. isNew for memory that was never used, which is all zeros
  const fill = (isNew: boolean) => {
    // a pack that is half in goes in whole here
    if (coming) {
      packs.push(coming.pack)
      coming = undefined
    }

    const all = bytes()

    all.fill(1, flagOf(pagedFrom), flagOf(sizeBytes))

    for (const pack of packs) {
      placeWhole(pack, isNew)
    }

    for (const piece of pieces) {
      all.set(piece.bytes, piece.address)
      all[flagOf(piece.address)] = 0
    }

    // what the game grew by is new to it again
    if (!isNew) {
      all.fill(0, sizeBytes)
    }
  }

  return {
    bytes,
    miss,
    fill,
    addSome,
    // the rest of the saved game, which addSome then takes in
    add: (pack: Pack) => {
      coming = { pack, run: 0, bytesFrom: 0 }
    },
  }
}

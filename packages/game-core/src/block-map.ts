// which blocks of a game's memory are still missing. the module reads the same map: it's a byte per block, 1 while the
// block is missing, in the unused end of the module's stack
export const PAGE_BYTES = 65_536
export const BLOCK_BYTES = 64

const mapAt = 4_194_304
// everything before this is the module's own data and its stack, which is always whole
const pagedFrom = 270_417_408

const flagOf = (address: number) => mapAt + address / BLOCK_BYTES

export function createBlockMap(memory: WebAssembly.Memory, sizeBytes: number) {
  let view = new Uint8Array(memory.buffer)

  // the buffer is another one after the memory has grown
  const bytes = () => {
    if (view.buffer !== memory.buffer) {
      view = new Uint8Array(memory.buffer)
    }

    return view
  }

  return {
    bytes,
    isMissing: (address: number) => bytes()[flagOf(address)] === 1,
    markPresent: (address: number, length: number) => {
      const from = Math.max(address, pagedFrom)
      const to = address + length

      if (from < to) {
        bytes().fill(0, flagOf(from), flagOf(to))
      }
    },
    markAllMissing: () => {
      bytes().fill(1, flagOf(pagedFrom), flagOf(sizeBytes))
    },
  }
}

export type BlockMap = ReturnType<typeof createBlockMap>

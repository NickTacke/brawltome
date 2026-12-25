// a game's memory at one moment, without the parts of it that are all zeros. the file is [pages, runs] as 32-bit
// numbers, the runs as [address, length], and then the bytes of the runs, one after another
export type SavedMemory = {
  // the whole memory's size, in pages of 64 KB
  pages: number
  runs: Array<[address: number, length: number]>
  bytes: Uint8Array
}

export const PAGE_BYTES = 65_536

const headerBytes = 8
const runBytes = 8
// what is all zeros is left out in parts of this size
const partBytes = 4096
const partWords = partBytes / 4

type Header = Pick<SavedMemory, 'pages' | 'runs'> & {
  bytesAt: number
  // of the file
  wholeBytes: number
}

// undefined for a file that ends before it does
export function readHeader(file: ArrayBuffer): Header | undefined {
  if (file.byteLength < headerBytes) {
    return undefined
  }

  const [pages, runCount] = new Uint32Array(file, 0, 2)
  const bytesAt = headerBytes + runCount * runBytes

  if (file.byteLength < bytesAt) {
    return undefined
  }

  const numbers = new Uint32Array(file, headerBytes, runCount * 2)

  const runs = Array.from({ length: runCount }, (_, run): [number, number] => {
    return [numbers[run * 2], numbers[run * 2 + 1]]
  })

  const wholeBytes = runs.reduce((total, [, length]) => total + length, bytesAt)

  return { pages, runs, bytesAt, wholeBytes }
}

export function readSavedMemory(file: ArrayBuffer): SavedMemory {
  const header = readHeader(file)

  if (!header) {
    throw new Error(`the saved game is cut off: ${file.byteLength} bytes`)
  }

  const { pages, runs, bytesAt, wholeBytes } = header

  if (file.byteLength !== wholeBytes) {
    throw new Error(`the saved game is cut off: ${file.byteLength} of ${wholeBytes} bytes`)
  }

  return { pages, runs, bytes: new Uint8Array(file, bytesAt) }
}

function isEmpty(words: Int32Array, from: number): boolean {
  for (let word = from; word < from + partWords; word++) {
    if (words[word] !== 0) {
      return false
    }
  }

  return true
}

export function saveMemory(memory: WebAssembly.Memory): SavedMemory {
  const words = new Int32Array(memory.buffer)
  const runs: SavedMemory['runs'] = []

  for (let address = 0; address < memory.buffer.byteLength; address += partBytes) {
    if (isEmpty(words, address / 4)) {
      continue
    }

    const last = runs.at(-1)

    if (last && last[0] + last[1] === address) {
      last[1] += partBytes
    } else {
      runs.push([address, partBytes])
    }
  }

  const bytes = new Uint8Array(runs.reduce((total, [, length]) => total + length, 0))
  let from = 0

  for (const [address, length] of runs) {
    bytes.set(new Uint8Array(memory.buffer, address, length), from)
    from += length
  }

  return { pages: memory.buffer.byteLength / PAGE_BYTES, runs, bytes }
}

export function restoreMemory(memory: WebAssembly.Memory, { runs, bytes }: SavedMemory): void {
  const all = new Uint8Array(memory.buffer)
  let from = 0
  let emptyFrom = 0

  for (const [address, length] of runs) {
    all.fill(0, emptyFrom, address)
    all.set(bytes.subarray(from, from + length), address)
    from += length
    emptyFrom = address + length
  }

  // what the game grew by since is new to it again
  all.fill(0, emptyFrom)
}

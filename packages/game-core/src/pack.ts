// a part of the saved game's memory. the file is [pages, runs, empty runs] as 32-bit numbers, the runs as [address,
// length], the empty runs the same way, and then the bytes of the runs that aren't empty, one after another
export type Pack = {
  // the whole memory's size, in pages of 64 KB
  pages: number
  runs: Array<[address: number, length: number]>
  // memory that is all zeros
  emptyRuns: Array<[address: number, length: number]>
  bytes: Uint8Array
}

const headerBytes = 12
const runBytes = 8

function runsIn(file: ArrayBuffer, from: number, count: number): Array<[number, number]> {
  const numbers = new Uint32Array(file, from, count * 2)

  return Array.from({ length: count }, (_, run) => [numbers[run * 2], numbers[run * 2 + 1]])
}

export function readPack(file: ArrayBuffer): Pack {
  if (file.byteLength < headerBytes) {
    throw new Error('the saved game is empty')
  }

  const [pages, runCount, emptyRunCount] = new Uint32Array(file, 0, 3)
  const emptyRunsAt = headerBytes + runCount * runBytes
  const bytesAt = emptyRunsAt + emptyRunCount * runBytes

  if (file.byteLength < bytesAt) {
    throw new Error(`the saved game is cut off: ${file.byteLength} of at least ${bytesAt} bytes`)
  }

  const runs = runsIn(file, headerBytes, runCount)
  const wholeBytes = runs.reduce((total, [, length]) => total + length, bytesAt)

  if (file.byteLength !== wholeBytes) {
    throw new Error(`the saved game is cut off: ${file.byteLength} of ${wholeBytes} bytes`)
  }

  return { pages, runs, emptyRuns: runsIn(file, emptyRunsAt, emptyRunCount), bytes: new Uint8Array(file, bytesAt) }
}

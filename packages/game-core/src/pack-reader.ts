// finds single blocks of a pack, for one that is too big to put in its place whole
import { BLOCK_BYTES } from './block-map'
import type { Pack } from './pack'

const noBytes = new Uint8Array(BLOCK_BYTES)

// the last run that starts at or before the address. a pack's runs are in the order of their addresses
function runBefore(runs: Pack['runs'], address: number): number {
  let low = 0
  let high = runs.length

  while (low < high) {
    const middle = (low + high) >>> 1

    if (runs[middle][0] <= address) {
      low = middle + 1
    } else {
      high = middle
    }
  }

  return low - 1
}

function offsetIn(runs: Pack['runs'], run: number, address: number): number | undefined {
  if (run < 0) {
    return undefined
  }

  const [start, length] = runs[run]
  const offset = address - start

  return offset < length ? offset : undefined
}

export function createPackReader({ runs, emptyRuns, bytes }: Pack) {
  const startsAt = new Uint32Array(runs.length)

  for (let run = 1; run < runs.length; run++) {
    startsAt[run] = startsAt[run - 1] + runs[run - 1][1]
  }

  return {
    blockAt: (address: number): Uint8Array | undefined => {
      const run = runBefore(runs, address)
      const offset = offsetIn(runs, run, address)

      if (offset !== undefined) {
        const from = startsAt[run] + offset

        return bytes.subarray(from, from + BLOCK_BYTES)
      }

      const isEmpty = offsetIn(emptyRuns, runBefore(emptyRuns, address), address) !== undefined

      return isEmpty ? noBytes : undefined
    },
  }
}

export type PackReader = ReturnType<typeof createPackReader>

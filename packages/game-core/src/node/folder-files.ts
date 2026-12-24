import { closeSync, existsSync, openSync, readSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliDecompress } from 'node:zlib'
import type { GameFiles } from '../game-files'
import { GAME_FILES } from '../game-files'

const decompress = promisify(brotliDecompress)

function bufferOf(bytes: Uint8Array): ArrayBuffer {
  const own = new ArrayBuffer(bytes.byteLength)

  new Uint8Array(own).set(bytes)

  return own
}

// a game's files in a folder, where each may be there as it is or compressed as <file>.br
export function folderFiles(folder: string): GameFiles {
  return {
    name: folder,
    read: async (file) => {
      const path = join(folder, file)

      return bufferOf(existsSync(path) ? await readFile(path) : await decompress(await readFile(`${path}.br`)))
    },
    readPiece: (address, length) => {
      const piece = new Uint8Array(length)
      const file = openSync(join(folder, GAME_FILES.whole), 'r')

      try {
        const read = readSync(file, piece, 0, length, address)

        if (read !== length) {
          throw new Error(`read ${length} bytes of ${folder}/${GAME_FILES.whole} at ${address}: got ${read}`)
        }
      } finally {
        closeSync(file)
      }

      return piece
    },
  }
}

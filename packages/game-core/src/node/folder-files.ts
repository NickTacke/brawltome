import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliDecompress, brotliDecompressSync } from 'node:zlib'
import type { GameFiles } from '../game-files'
import { pieceFile } from '../game-files'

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
    readPiece: (piece) => {
      const path = join(folder, pieceFile(piece))

      return new Uint8Array(existsSync(path) ? readFileSync(path) : brotliDecompressSync(readFileSync(`${path}.br`)))
    },
  }
}

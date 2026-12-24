import type { GameFiles } from './game-files'
import { pieceFile } from './game-files'

function withSlash(address: string): string {
  return address.endsWith('/') ? address : `${address}/`
}

const waitMs = 30_000

// a game's files at an address, for a browser's worker. only a worker may wait for a piece without freezing the page
export function webFiles(address: string): GameFiles {
  if (typeof XMLHttpRequest === 'undefined' || typeof document !== 'undefined') {
    throw new Error('webFiles is for a worker in a browser. elsewhere use folderFiles or urlFiles of game-core/node')
  }

  const base = withSlash(address)

  return {
    name: address,
    read: async (file) => {
      const response = await fetch(`${base}${file}`)

      if (!response.ok) {
        throw new Error(`load ${base}${file}: ${response.status}`)
      }

      return response.arrayBuffer()
    },
    readPiece: (piece) => {
      const url = `${base}${pieceFile(piece)}`
      const request = new XMLHttpRequest()

      request.open('GET', url, false)
      request.responseType = 'arraybuffer'
      request.timeout = waitMs
      request.send()

      const bytes: unknown = request.response

      if (request.status !== 200 || !(bytes instanceof ArrayBuffer)) {
        throw new Error(`load ${url}: ${request.status}`)
      }

      return new Uint8Array(bytes)
    },
  }
}

import type { GameFiles } from './game-files'
import { GAME_FILES } from './game-files'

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
    readPiece: (from, length) => {
      const request = new XMLHttpRequest()

      request.open('GET', `${base}${GAME_FILES.whole}`, false)
      request.setRequestHeader('Range', `bytes=${from}-${from + length - 1}`)
      request.responseType = 'arraybuffer'
      request.timeout = waitMs
      request.send()

      const piece: unknown = request.response

      // a server that doesn't do ranges would answer the whole 1.4 GB
      if (request.status !== 206 || !(piece instanceof ArrayBuffer) || piece.byteLength !== length) {
        throw new Error(`load ${length} bytes of ${base}${GAME_FILES.whole} at ${from}: ${request.status}`)
      }

      return new Uint8Array(piece)
    },
  }
}

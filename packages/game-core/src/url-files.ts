import type { GameFiles, OnPiece } from './game-files'

function readPieces(body: ReadableStream<Uint8Array<ArrayBuffer>>, onPiece: OnPiece): Promise<ArrayBuffer> {
  const watched = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform: (piece, out) => {
      onPiece(piece)
      out.enqueue(piece)
    },
  })

  return new Response(body.pipeThrough(watched)).arrayBuffer()
}

// a game's files at an address
export function urlFiles(address: string): GameFiles {
  const base = address.endsWith('/') ? address : `${address}/`

  return {
    name: address,
    read: async (file, onPiece) => {
      const response = await fetch(`${base}${file}`)

      if (!response.ok) {
        throw new Error(`load ${base}${file}: ${response.status}`)
      }

      return onPiece && response.body ? readPieces(response.body, onPiece) : response.arrayBuffer()
    },
  }
}

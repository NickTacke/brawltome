import { Worker } from 'node:worker_threads'
import type { GameFiles } from '../game-files'
import { PIECE_BYTES, pieceFile } from '../game-files'

const failed = 2

// runs in a thread of its own, so this one can stand still until the piece is there
const threadCode = `
const { parentPort } = require('node:worker_threads')

parentPort.on('message', async ({ url, state, bytes }) => {
  const done = new Int32Array(state)

  try {
    const response = await fetch(url)

    if (!response.ok) {
      throw new Error(String(response.status))
    }

    const piece = new Uint8Array(await response.arrayBuffer())

    // a file that is too long fails here
    new Uint8Array(bytes).set(piece)
    done[1] = piece.length
    Atomics.store(done, 0, 1)
  } catch {
    Atomics.store(done, 0, ${failed})
  }

  Atomics.notify(done, 0)
})
`

function startThread(): Worker {
  const thread = new Worker(threadCode, { eval: true })

  // it never keeps a program from ending
  thread.unref()

  return thread
}

// waitMs is how long a piece may take to come in
type UrlOptions = { waitMs?: number }

// a game's files at an address, for Node and Bun
export function urlFiles(address: string, { waitMs = 30_000 }: UrlOptions = {}): GameFiles {
  const base = address.endsWith('/') ? address : `${address}/`
  let thread: Worker | undefined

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
      // whether it is done, and how long the piece is
      const state = new Int32Array(new SharedArrayBuffer(8))
      const bytes = new SharedArrayBuffer(PIECE_BYTES)

      thread ??= startThread()
      thread.postMessage({ url, state: state.buffer, bytes })
      Atomics.wait(state, 0, 0, waitMs)

      if (Atomics.load(state, 0) !== 1) {
        throw new Error(`load ${url}`)
      }

      return new Uint8Array(bytes).slice(0, state[1])
    },
    close: () => {
      void thread?.terminate()
      thread = undefined
    },
  }
}

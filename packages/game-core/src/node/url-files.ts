import { Worker } from 'node:worker_threads'
import type { GameFiles } from '../game-files'
import { GAME_FILES } from '../game-files'

const failed = 2

// runs in a thread of its own, so this one can stand still until the piece is there
const threadCode = `
const { parentPort } = require('node:worker_threads')

parentPort.on('message', async ({ url, from, state, bytes }) => {
  const done = new Int32Array(state)

  try {
    const range = 'bytes=' + from + '-' + (from + bytes.byteLength - 1)
    const response = await fetch(url, { headers: { range } })

    // a server that doesn't do ranges would answer the whole 1.4 GB
    if (response.status !== 206) {
      throw new Error(String(response.status))
    }

    const piece = new Uint8Array(await response.arrayBuffer())

    if (piece.length !== bytes.byteLength) {
      throw new Error('cut off')
    }

    new Uint8Array(bytes).set(piece)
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
    readPiece: (from, length) => {
      const state = new Int32Array(new SharedArrayBuffer(4))
      const bytes = new SharedArrayBuffer(length)

      thread ??= startThread()
      thread.postMessage({ url: `${base}${GAME_FILES.whole}`, from, state: state.buffer, bytes })
      Atomics.wait(state, 0, 0, waitMs)

      if (Atomics.load(state, 0) !== 1) {
        throw new Error(`load ${length} bytes of ${base}${GAME_FILES.whole} at ${from}`)
      }

      return new Uint8Array(bytes).slice()
    },
    close: () => {
      void thread?.terminate()
      thread = undefined
    },
  }
}

import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { urlFiles } from '../src'
import { folderFiles } from '../src/node'

let folder: string

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'game-files-'))
  await Bun.write(join(folder, 'game.json'), '{"plain":true}')
  await Bun.write(join(folder, 'save.bin.br'), brotliCompressSync('compressed'))
})

afterAll(async () => {
  await rm(folder, { recursive: true })
})

const textOf = (file: ArrayBuffer) => new TextDecoder().decode(file)

test('a folder gives its files as they are or compressed', async () => {
  const files = folderFiles(folder)

  expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')
  expect(textOf(await files.read('save.bin'))).toBe('compressed')
})

test('an address gives its files, and says which one is not there', async () => {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: ({ url }) => {
      return url.endsWith('/11.00/game.json') ? new Response('{"plain":true}') : new Response(null, { status: 404 })
    },
  })

  try {
    const address = `${server.url}11.00`
    const files = urlFiles(address)

    expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')

    const pieces: string[] = []
    const watched = await files.read('game.json', (piece) => pieces.push(new TextDecoder().decode(piece)))

    expect(textOf(watched)).toBe('{"plain":true}')
    expect(pieces.join('')).toBe('{"plain":true}')
    await expect(files.read('save.bin')).rejects.toThrow(`load ${address}/save.bin: 404`)
  } finally {
    await server.stop(true)
  }
})

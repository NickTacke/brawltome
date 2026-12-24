import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { PIECE_BYTES } from '../src/game-files'
import { folderFiles, urlFiles } from '../src/node'

const piece = Uint8Array.from({ length: 1000 }, (_, index) => index % 251)
let folder: string

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'game-files-'))
  await Bun.write(join(folder, 'game.json'), '{"plain":true}')
  await Bun.write(join(folder, 'save.bin.br'), brotliCompressSync('compressed'))
  await Bun.write(join(folder, 'whole/3.bin'), piece)
  await Bun.write(join(folder, 'whole/4.bin.br'), brotliCompressSync(piece))
  await Bun.write(join(folder, 'whole/5.bin'), new Uint8Array(PIECE_BYTES + 1))
})

afterAll(async () => {
  await rm(folder, { recursive: true })
})

const textOf = (file: ArrayBuffer) => new TextDecoder().decode(file)

test('a folder gives its files as they are or compressed, and any piece at once', async () => {
  const files = folderFiles(folder)

  expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')
  expect(textOf(await files.read('save.bin'))).toBe('compressed')
  expect(files.readPiece(3)).toEqual(piece)
  expect(files.readPiece(4)).toEqual(piece)
})

// the server is a program of its own: this thread stands still while it waits for a piece
async function withServer(waitsMs: number, visit: (address: string) => Promise<void>): Promise<void> {
  const code = `
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
      await Bun.sleep(${waitsMs})
      const file = Bun.file(process.argv[1] + new URL(request.url).pathname)
      return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 })
    } })
    console.log(server.url.href)
  `

  const server = Bun.spawn([process.execPath, '-e', code, folder], { stdout: 'pipe' })

  try {
    const { value } = await server.stdout.getReader().read()

    await visit(new TextDecoder().decode(value).trim())
  } finally {
    server.kill()
    await server.exited
  }
}

test('an address gives the same, also after it was closed', async () => {
  await withServer(0, async (address) => {
    const files = urlFiles(address)

    expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')
    expect(files.readPiece(3)).toEqual(piece)
    files.close?.()
    expect(files.readPiece(3)).toEqual(piece)
  })
})

test('a piece fails that is not there, or longer than one can be', async () => {
  await withServer(0, async (address) => {
    const files = urlFiles(address)

    expect(() => files.readPiece(9)).toThrow(`load ${address}whole/9.bin`)
    expect(() => files.readPiece(5)).toThrow('whole/5.bin')
  })
})

test('a piece that never comes in is not waited for without end', async () => {
  await withServer(5000, async (address) => {
    expect(() => urlFiles(address, { waitMs: 500 }).readPiece(3)).toThrow('load ')
  })
})

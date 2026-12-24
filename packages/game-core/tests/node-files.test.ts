import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { folderFiles, urlFiles } from '../src/node'

const whole = Uint8Array.from({ length: 100_000 }, (_, index) => index % 251)
let folder: string

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'game-files-'))
  await Bun.write(join(folder, 'game.json'), '{"plain":true}')
  await Bun.write(join(folder, 'save.bin.br'), brotliCompressSync('compressed'))
  await Bun.write(join(folder, 'whole.bin'), whole)
})

afterAll(async () => {
  await rm(folder, { recursive: true })
})

const textOf = (file: ArrayBuffer) => new TextDecoder().decode(file)

test('a folder gives its files as they are or compressed, and any piece at once', async () => {
  const files = folderFiles(folder)

  expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')
  expect(textOf(await files.read('save.bin'))).toBe('compressed')
  expect(files.readPiece(70_000, 300)).toEqual(whole.slice(70_000, 70_300))
  expect(() => files.readPiece(99_999, 300)).toThrow('got 1')
})

type Ranges = 'whole pieces' | 'short pieces' | 'none' | 'no answer'

// the server is a program of its own: this thread stands still while it waits for a piece
async function withServer(ranges: Ranges, visit: (address: string) => Promise<void>): Promise<void> {
  const code = `
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
      const [, from, to] = /bytes=(\\d+)-(\\d+)/.exec(request.headers.get('range') ?? '') ?? []
      if (${ranges === 'no answer'}) await Bun.sleep(5000)
      const file = Bun.file(process.argv[1] + new URL(request.url).pathname)
      const bytes = await file.bytes()
      const end = +to + (${ranges === 'short pieces'} ? 0 : 1)
      return from && ${ranges !== 'none'} ? new Response(bytes.slice(+from, end), { status: 206 }) : new Response(bytes)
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
  await withServer('whole pieces', async (address) => {
    const files = urlFiles(address)

    expect(textOf(await files.read('game.json'))).toBe('{"plain":true}')
    expect(files.readPiece(70_000, 300)).toEqual(whole.slice(70_000, 70_300))
    files.close?.()
    expect(files.readPiece(5, 10)).toEqual(whole.slice(5, 15))
  })
})

test.each(['none', 'short pieces', 'no answer'] as const)('an address with %s for ranges fails', async (ranges) => {
  await withServer(ranges, async (address) => {
    expect(() => urlFiles(address, { waitMs: 500 }).readPiece(0, 10)).toThrow('load 10 bytes of')
  })
})

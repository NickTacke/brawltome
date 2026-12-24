// serves a folder of game files as the site's file host will: compressed where there is a .br next to it, with byte
// ranges for the whole saved game, and to any origin. serve-files.ts <folder> [port]
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const [folder, port = '3311'] = process.argv.slice(2)

if (!folder) {
  throw new Error('serve-files.ts <folder> [port]')
}

const types: Record<string, string> = {
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
}

const headersOf = (path: string) => ({
  'access-control-allow-origin': '*',
  'content-type': types[extname(path)] ?? 'application/octet-stream',
})

const rangeIn = (request: Request) => /^bytes=(\d+)-(\d+)$/.exec(request.headers.get('range') ?? '')

function answer(request: Request): Response {
  const path = join(folder, normalize(decodeURIComponent(new URL(request.url).pathname)))
  const range = rangeIn(request)
  const headers = headersOf(path)

  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])]
    const file = Bun.file(path)

    return new Response(file.slice(from, to + 1), {
      status: 206,
      headers: { ...headers, 'content-range': `bytes ${from}-${to}/${file.size}` },
    })
  }

  if (existsSync(`${path}.br`)) {
    return new Response(Bun.file(`${path}.br`), { headers: { ...headers, 'content-encoding': 'br' } })
  }

  return existsSync(path) ? new Response(Bun.file(path), { headers }) : new Response(null, { status: 404, headers })
}

const server = Bun.serve({ hostname: '127.0.0.1', port: Number(port), fetch: answer })

console.info(`the files in ${folder} are at ${server.url}`)

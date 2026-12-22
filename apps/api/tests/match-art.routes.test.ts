import { describe, expect, mock, test } from 'bun:test'
import type { MatchArtFile } from '@brawltome/replays'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { createMatchArtRoutes } from '../src/routes/match-art.routes'

const matchId = '4a6d0c55-2b0e-4f7e-9d1a-3c5b7e9f1a2b'
const attempt = 'dev-1-9d3c1f0e-0a51-4f6c-9a43-5d1e2f3a4b5c'
const groupPath = `art/${'1'.repeat(32)}.json`
const url = `/${matchId}/${attempt}/${groupPath}`
const body = '{"pieces":[]}'

function routes(file: MatchArtFile) {
  const read = mock(async () => file)

  return { app: createMatchArtRoutes({ matchArt: { read }, artBaseUrl: 'https://art.brawltome.app' }), read }
}

const packed: MatchArtFile = {
  status: 'packed',
  gzipped: Bun.gzipSync(new TextEncoder().encode(body)),
  contentType: 'application/json',
}

describe('match art routes', () => {
  test('a file in the pack goes out gzipped, to any origin, and may be kept for good', async () => {
    const { app, read } = routes(packed)
    const response = await app.request(url, { headers: { 'accept-encoding': 'gzip, br', origin: 'https://site.test' } })

    expect(read).toHaveBeenCalledWith(matchId, attempt, groupPath)
    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(response.headers.get('content-encoding')).toBe('gzip')
    expect(response.headers.get('vary')).toBe('accept-encoding')
    expect(response.headers.get('cache-control')).toContain('immutable')
    expect(new TextDecoder().decode(Bun.gunzipSync(await response.arrayBuffer()))).toBe(body)
  })

  test('a caller that takes no gzip gets the file unpacked', async () => {
    const response = await routes(packed).app.request(url, { headers: { 'accept-encoding': 'identity' } })

    expect(response.headers.has('content-encoding')).toBe(false)
    expect(await response.text()).toBe(body)
  })

  test('a file matches share is a redirect to the art host, readable from any origin', async () => {
    const response = await routes({ status: 'shared' }).app.request(url)

    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(`https://art.brawltome.app/${groupPath}`)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })

  // a page's own fetch may add a header, such as a tracing library's, and the browser then asks first
  test('a preflight is allowed from any origin, whatever the api allows elsewhere', async () => {
    const app = new Hono()

    app.route('/match-art', routes(packed).app)
    app.use('/*', cors({ origin: () => null, credentials: true }))

    const headers = {
      origin: 'https://site.test',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'x-trace',
    }

    const asked = await app.request(`/match-art${url}`, { method: 'OPTIONS', headers })
    const answered = await app.request(`/match-art${url}`, { headers })

    expect(asked.status).toBe(204)
    expect(asked.headers.get('access-control-allow-origin')).toBe('*')
    expect(asked.headers.get('access-control-allow-headers')).toBe('x-trace')
    expect(answered.headers.get('access-control-allow-origin')).toBe('*')
    expect(answered.headers.has('access-control-allow-credentials')).toBe(false)
  })

  test('a head request gets the headers alone', async () => {
    const response = await routes(packed).app.request(url, { method: 'HEAD', headers: { 'accept-encoding': 'gzip' } })

    expect(response.status).toBe(200)
    expect(response.headers.get('content-encoding')).toBe('gzip')
    expect((await response.arrayBuffer()).byteLength).toBe(0)
  })

  test('nothing found is a 404 no cache keeps', async () => {
    const response = await routes({ status: 'not-found' }).app.request(url)

    expect(response.status).toBe(404)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })
})

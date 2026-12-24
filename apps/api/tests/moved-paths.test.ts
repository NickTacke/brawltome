import { describe, expect, test } from 'bun:test'
import { followMovedPath } from '../src/orpc/moved-paths'

const moves = [{ from: '/old', to: '/new/home' }]

function pathAfterMove(path: string): string {
  const followed = followMovedPath(new Request(`http://api.test${path}`), '/v1', moves)

  return followed.url.replace('http://api.test', '')
}

describe('followMovedPath', () => {
  test('answers the old address and everything below it at the new one', () => {
    expect(pathAfterMove('/v1/old')).toBe('/v1/new/home')
    expect(pathAfterMove('/v1/old/7/art?size=2')).toBe('/v1/new/home/7/art?size=2')
  })

  test('leaves an escaped id as it was sent', () => {
    expect(pathAfterMove('/v1/old/a%2Fb')).toBe('/v1/new/home/a%2Fb')
  })

  test('leaves every other address alone', () => {
    expect(pathAfterMove('/v1/older')).toBe('/v1/older')
    expect(pathAfterMove('/v1/new/home')).toBe('/v1/new/home')
    expect(pathAfterMove('/old')).toBe('/old')
  })

  test('keeps the method, the headers and the body', async () => {
    const sent = new Request('http://api.test/v1/old', { method: 'POST', headers: { 'x-key': 'k' }, body: 'file' })
    const followed = followMovedPath(sent, '/v1', moves)

    expect([followed.method, followed.headers.get('x-key'), await followed.text()]).toEqual(['POST', 'k', 'file'])
  })
})

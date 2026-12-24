import { describe, expect, test } from 'bun:test'
import { acceptsGzip } from '../api/accept-encoding'

describe('accepting gzip', () => {
  test.each([
    [undefined, true],
    ['gzip', true],
    ['gzip, deflate, br', true],
    ['GZIP', true],
    ['gzip;q=0.5', true],
    ['*', true],
    ['br, *;q=0.1', true],
    ['', false],
    ['identity', false],
    ['deflate, br', false],
    ['gzip;q=0', false],
    ['*;q=0', false],
    ['*, gzip;q=0', false],
  ])('%p is %p', (acceptEncoding: string | undefined, expected: boolean) => {
    expect(acceptsGzip(acceptEncoding)).toBe(expected)
  })
})

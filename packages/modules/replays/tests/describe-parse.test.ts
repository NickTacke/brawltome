import { describe, expect, test } from 'bun:test'
import { describeParse } from '../api/describe-parse'

const id = '0b7e7f1c-2b1e-4c1a-9d3e-5f6a7b8c9d0e'
const parse = { id, visibility: 'private' } as const
const notDone = { patch: null, build: null, isReliable: null, failure: null, art: null }
const art = { state: 'queued', manifestUrl: null, baseUrl: 'https://art.brawltome.app' } as const

describe('a parse as its client sees it', () => {
  test('is queued, done or expired as its file is', () => {
    expect(describeParse(parse, { status: 'queued' }, null)).toEqual({ ...parse, status: 'queued', ...notDone })
    expect(describeParse(parse, { status: 'gone' }, null)).toEqual({ ...parse, status: 'expired', ...notDone })

    expect(describeParse(parse, { status: 'done', build: 'dev-1', patch: '11.00', isReliable: true }, art)).toEqual({
      ...parse,
      status: 'done',
      patch: '11.00',
      build: 'dev-1',
      isReliable: true,
      failure: null,
      art,
    })
  })

  test('names an unsupported patch, and calls every other failure a failed parse', () => {
    const unsupported = describeParse(parse, { status: 'failed', failure: 'patch-not-supported' }, null)

    expect(unsupported).toEqual({ ...parse, status: 'failed', ...notDone, failure: 'patch-not-supported' })

    for (const failure of ['game-error', 'unreadable', 'never-ended', 'unknown-format', 'worker-error'] as const) {
      expect(describeParse(parse, { status: 'failed', failure }, null).failure).toBe('parse-failed')
    }
  })
})

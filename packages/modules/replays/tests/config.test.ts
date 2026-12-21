import { describe, expect, test } from 'bun:test'
import { readReplaysConfig } from '../config'

const operator = '14b22ce8-bb52-4181-a5de-dcc1349c5b70'

describe('readReplaysConfig', () => {
  test('reads the operators, skipping blanks, and keeps replays closed by default', () => {
    expect(readReplaysConfig({ REPLAY_OPERATOR_ACCOUNTS: `${operator}, ` })).toEqual({
      operatorAccountIds: [operator],
      isOpen: false,
    })
  })

  test('without any setting there are no operators', () => {
    expect(readReplaysConfig({})).toEqual({ operatorAccountIds: [], isOpen: false })
  })

  test('replays open to everyone only when REPLAYS_OPEN is true', () => {
    expect(readReplaysConfig({ REPLAYS_OPEN: 'true' }).isOpen).toBe(true)
    expect(readReplaysConfig({ REPLAYS_OPEN: 'yes' }).isOpen).toBe(false)
  })

  test('an operator that is not an account id is refused', () => {
    expect(() => readReplaysConfig({ REPLAY_OPERATOR_ACCOUNTS: 'nick' })).toThrow('REPLAY_OPERATOR_ACCOUNTS')
  })
})

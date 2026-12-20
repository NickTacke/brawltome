import { describe, expect, test } from 'bun:test'
import type { PrimaryPlayerVerificationStateContract } from '../src/account'
import { parsePrimaryPlayerVerificationStateOutput, pinnedPlayerOrderInputSchema } from '../src/account'

describe('pinnedPlayerOrderInputSchema', () => {
  test('requires a complete duplicate-free order payload shape', () => {
    expect(pinnedPlayerOrderInputSchema.parse({ brawlhallaIds: [43, 42] })).toEqual({ brawlhallaIds: [43, 42] })
    expect(() => pinnedPlayerOrderInputSchema.parse({ brawlhallaIds: [42, 42] })).toThrow()

    expect(() =>
      pinnedPlayerOrderInputSchema.parse({ brawlhallaIds: Array.from({ length: 101 }, (_, index) => index + 1) }),
    ).toThrow()

    expect(() =>
      pinnedPlayerOrderInputSchema.parse({ accountId: '2f1b5ca7-0c73-4ac8-93ea-a22a663cb295', brawlhallaIds: [42] }),
    ).toThrow()
  })
})

describe('primaryPlayerVerificationStateSchema', () => {
  test('exposes ownership and immutable attempt history without proof subjects', () => {
    const state: PrimaryPlayerVerificationStateContract = {
      primaryPlayer: {
        brawlhallaId: 42,
        name: 'Ada',
        verifiedAt: '2026-08-10T10:02:00.000Z',
      },
      attempts: [
        {
          id: '5f689990-dc60-4d70-bd1c-7b49b89786b7',
          status: 'verified',
          startedAt: '2026-08-10T10:00:00.000Z',
          completedAt: '2026-08-10T10:02:00.000Z',
          player: { brawlhallaId: 42, name: 'Ada' },
        },
        {
          id: '96750f84-193c-42e4-a02e-b955af34d397',
          status: 'conflict',
          startedAt: '2026-08-09T10:00:00.000Z',
          completedAt: '2026-08-09T10:02:00.000Z',
          player: null,
        },
      ],
    }

    expect(parsePrimaryPlayerVerificationStateOutput(state)).toEqual(state)

    expect(() =>
      parsePrimaryPlayerVerificationStateOutput({
        ...state,
        attempts: [{ ...state.attempts[0], steamId: 'private-proof-subject' }],
      }),
    ).toThrow()
  })

  test('rejects impossible pending and verified states', () => {
    const base = {
      id: '5f689990-dc60-4d70-bd1c-7b49b89786b7',
      startedAt: '2026-08-10T10:00:00.000Z',
      completedAt: '2026-08-10T10:02:00.000Z',
      player: null,
    }

    expect(() =>
      parsePrimaryPlayerVerificationStateOutput({
        primaryPlayer: null,
        attempts: [{ ...base, status: 'pending' }],
      }),
    ).toThrow()

    expect(() =>
      parsePrimaryPlayerVerificationStateOutput({
        primaryPlayer: null,
        attempts: [{ ...base, status: 'verified' }],
      }),
    ).toThrow()
  })
})

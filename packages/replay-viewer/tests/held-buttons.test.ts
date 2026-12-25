import { describe, expect, test } from 'bun:test'
import type { Match } from '@brawltome/match-drawing'
import { heldButtonsAt } from '../src/held-buttons'

function matchIn(move: string): Match {
  const state = { 1: { move: [[0, move]] } }

  return { timeline: { state } } as unknown as Match
}

describe('the inputs overlay', () => {
  test.each([
    ['SwordAirSideCombo', 'sAir'],
    ['AxeNeutral', 'nLight'],
    ['BaseSmashDown', 'dSig'],
    ['SwordAirUpHeavy', 'Rec'],
    ['SwordGroundPound', 'GP'],
    ['GreatswordSNBridge', 'nLight'],
    ['', ''],
  ])('writes %p as %p', (move, written) => {
    expect(heldButtonsAt(matchIn(move), 1, 5).move).toBe(written)
  })
})

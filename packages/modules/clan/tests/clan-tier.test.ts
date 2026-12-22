import { describe, expect, test } from 'bun:test'
import { tierOfClan } from '../domain/clan-tier'

describe('tierOfClan', () => {
  test.each([
    ['0', 1, 15],
    ['19999', 1, 15],
    ['20000', 2, 50],
    ['220000', 3, 100],
    ['1020000', 4, 150],
    ['3019999', 4, 150],
    ['3020000', 5, 200],
    ['9'.repeat(40), 5, 200],
  ])('gives a guild with %s xp tier %d and room for %d', (clanXp, tier, memberLimit) => {
    expect(tierOfClan(clanXp)).toEqual({ tier, memberLimit })
  })
})

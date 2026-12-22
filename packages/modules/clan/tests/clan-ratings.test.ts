import { describe, expect, test } from 'bun:test'
import type { MemberRating } from '../domain/clan-ratings'
import { rateClan } from '../domain/clan-ratings'

function member(brawlhallaId: number, rating: number, tier: string | null = 'Gold 3'): MemberRating {
  return { brawlhallaId, rating, tier, mainLegend: `legend ${brawlhallaId}` }
}

describe('rateClan', () => {
  test('counts the members of each rank by their tier, not their rating', () => {
    const members = [
      member(1, 2520, 'Valhallan'),
      member(2, 1990, 'Diamond'),
      member(3, 1995, 'Platinum 5'),
      member(4, 1400, 'Gold 0'),
      member(5, 1200, 'Silver 2'),
      member(6, 1000, 'Bronze 1'),
      member(7, 700, 'Tin 4'),
      member(8, 1500, null),
    ]

    expect(rateClan(members)).toMatchObject({
      ratedMembers: 8,
      valhallan: 1,
      diamond: 1,
      platinum: 1,
      gold: 1,
      silverOrLower: 4,
    })
  })

  test('rounds the average and names the best member', () => {
    expect(rateClan([member(1, 1500), member(2, 1801), member(3, 1700)])).toMatchObject({
      averageRating: 1667,
      topPlayerId: 2,
      topRating: 1801,
      topLegend: 'legend 2',
    })
  })

  test('keeps the same top player when two are tied', () => {
    expect(rateClan([member(9, 1800), member(4, 1800)]).topPlayerId).toBe(4)
    expect(rateClan([member(4, 1800), member(9, 1800)]).topPlayerId).toBe(4)
  })

  test('has no average and no top player without rated members', () => {
    expect(rateClan([])).toMatchObject({ ratedMembers: 0, averageRating: null, topPlayerId: null, topRating: null })
  })
})

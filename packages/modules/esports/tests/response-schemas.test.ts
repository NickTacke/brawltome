import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { matchesResponseSchema, placementsResponseSchema, powerRankingResponseSchema } from '../source/response-schemas'

// the three players the domain tests use: two pros with long histories and one player without a power ranking
const savedPlayers = [110282750, 31675679, 90427355]

function savedPlayer(brawlhallaId: number) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${brawlhallaId}.json`, import.meta.url), 'utf8'))
}

describe('brawltools response schemas', () => {
  test.each(savedPlayers)('take every saved answer of player %d', (brawlhallaId) => {
    const saved = savedPlayer(brawlhallaId)
    const events = Object.values(saved.matches)

    expect(powerRankingResponseSchema.safeParse(saved.pr1v1).success).toBe(true)
    expect(powerRankingResponseSchema.safeParse(saved.pr2v2).success).toBe(true)
    expect(placementsResponseSchema.safeParse({ playerPlacements: saved.placements1v1 }).success).toBe(true)
    expect(placementsResponseSchema.safeParse({ playerPlacements: saved.placements2v2 }).success).toBe(true)
    expect(events.length).toBeGreaterThan(0)

    for (const playerMatches of events) {
      expect(matchesResponseSchema.safeParse({ playerMatches }).success).toBe(true)
    }
  })
})

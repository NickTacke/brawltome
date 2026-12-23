import { describe, expect, test } from 'bun:test'
import type { StoredPlayerNames } from '../domain/player-names'
import { choosePlayerNames, matchedOtherName, readableAliases } from '../domain/player-names'

const brawlhallaId = 7

function stored(changes: Partial<StoredPlayerNames>): StoredPlayerNames {
  return { ranked: null, career: null, leaderboard: null, imported: null, aliases: [], ...changes }
}

describe('choosePlayerNames', () => {
  test('lists every other name they were seen under', () => {
    const names = stored({
      ranked: { name: 'Now', observedAt: new Date('2026-10-05T12:00:00Z') },
      career: { name: 'Before', observedAt: new Date('2026-10-01T12:00:00Z') },
      leaderboard: { name: 'On the ladder', observedAt: new Date('2026-10-06T12:00:00Z') },
      imported: 'Long ago',
      aliases: ['Once', 'Before', 'Now'],
    })

    expect(choosePlayerNames(brawlhallaId, names)).toEqual({
      name: 'Now',
      aliases: ['Once', 'Before', 'On the ladder', 'Long ago'],
    })
  })

  test('leaves a placeholder out of the other names', () => {
    const names = stored({
      ranked: { name: 'Now', observedAt: new Date('2026-10-05T12:00:00Z') },
      career: { name: `Player ${brawlhallaId}`, observedAt: new Date('2026-10-01T12:00:00Z') },
    })

    expect(choosePlayerNames(brawlhallaId, names)?.aliases).toEqual([])
  })

  test('falls back to the imported name', () => {
    expect(choosePlayerNames(brawlhallaId, stored({ imported: 'Long ago' }))?.name).toBe('Long ago')
  })

  test('is null for a player with nothing but a placeholder', () => {
    const placeholder = { name: `Player ${brawlhallaId}`, observedAt: new Date() }

    expect(choosePlayerNames(brawlhallaId, stored({ ranked: placeholder }))).toBeNull()
  })
})

describe('readableAliases', () => {
  const readable = (name: string, aliases: string[]) => readableAliases(brawlhallaId, { name, aliases })

  test('repairs a name the api encoded twice, and lists it once', () => {
    expect(readable('Now', ['MÃ¼ller', 'Müller', 'jurgy'])).toEqual(['Müller', 'jurgy'])
  })

  test('leaves out the name itself, other casings and names nobody can read', () => {
    expect(readable('Jakeyy', ['JAKEYY', 'jakey', 'Jakey', '​', `Player ${brawlhallaId}`])).toEqual(['jakey'])
  })
})

describe('matchedOtherName', () => {
  const otherNames = ['Zoë', 'Once']

  test('finds the matched alias among the names shown, repaired and in any case', () => {
    expect(matchedOtherName(otherNames, 'once')).toBe('Once')
    expect(matchedOtherName(otherNames, 'ZoÃ«')).toBe('Zoë')
  })

  test('is null without a matched alias, and for one that is no longer shown', () => {
    expect(matchedOtherName(otherNames, null)).toBeNull()
    expect(matchedOtherName(otherNames, 'Forgotten')).toBeNull()
  })
})

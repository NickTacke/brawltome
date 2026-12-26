import { expect, test } from 'bun:test'
import type { PlayerLegendPlacesContract, PlayerRankedProfileContract } from '@brawltome/contracts'
import { placesStillHeld, rankedLegendsWith } from '../src/server/ranked-legends'

const monday = '2026-12-21T12:00:00.000Z'
const tuesday = '2026-12-22T12:00:00.000Z'
const wednesday = '2026-12-23T12:00:00.000Z'

const standing = { tier: 'Gold 1', rating: 1400, peakRating: 1450, wins: 6, games: 12 }
const ada = { ...standing, legendId: 14, legendNameKey: 'ada' }
const wuShang = { ...standing, legendId: 29, legendNameKey: 'wu shang' }

const profile = { lastSuccessAt: tuesday, snapshot: { rankedLegends: [ada, wuShang] } } as PlayerRankedProfileContract
const seen = { tier: 'Platinum 4', rating: 1900, peakRating: 1950, wins: 30, games: 50 }

function placeOf(id: number, name: string, seenAt: string): PlayerLegendPlacesContract['places'][number] {
  return { legend: { id, name }, rank: { region: 1, global: 2 }, region: 'EU', ...seen, seenAt }
}

test('a place from a newer look than the profile brings its own numbers', () => {
  const newer = { ...seen, legendId: 29, legendNameKey: 'wu shang' }

  expect(rankedLegendsWith(profile, [placeOf(29, 'Wu Shang', wednesday)])).toEqual([ada, newer])
  expect(rankedLegendsWith(null, [placeOf(29, 'Wu Shang', wednesday)])).toEqual([newer])
})

test('a newer profile keeps its numbers, and the place adds a legend it does not have', () => {
  const places = [placeOf(14, 'Ada', monday), placeOf(15, 'Sentinel', monday)]

  expect(rankedLegendsWith(profile, places)).toEqual([
    ada,
    wuShang,
    { ...seen, legendId: 15, legendNameKey: 'sentinel' },
  ])
})

test('a place goes once a refresh shows the player below where the board starts', () => {
  const places = [placeOf(14, 'Ada', monday), placeOf(29, 'Wu Shang', monday), placeOf(15, 'Sentinel', monday)]

  const refreshed = [
    { ...ada, rating: 1799 },
    { ...wuShang, rating: 1800 },
  ]

  expect(placesStillHeld(places, refreshed).map(({ legend }) => legend.name)).toEqual(['Wu Shang', 'Sentinel'])
})

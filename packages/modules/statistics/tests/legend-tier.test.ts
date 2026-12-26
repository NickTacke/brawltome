import { expect, test } from 'bun:test'
import { boardLegendTier } from '../domain/legend-tier'

test.each([
  [1800, 1850, 'Platinum 2'],
  [1807, 1807, 'Platinum 2'],
  [1808, 1808, 'Platinum 3'],
  [1935, 1999, 'Platinum 4'],
  [1936, 1936, 'Platinum 5'],
  [2000, 2000, 'Diamond'],
  [1815, 2021, 'Diamond'],
])('a legend at %i with a peak of %i is %s', (rating, peakRating, tier) => {
  expect(boardLegendTier({ rating, peakRating })).toBe(tier)
})

import { ratingBands } from '../player/player-format'
import type { RegionChoice } from './RegionSelect'
import { statsRegions } from './regions'
import { stats } from './stats-data'

export const lowestRating = 700
const ratingStep = 10
const stepsPerBar = 2
export const ratingPerBar = ratingStep * stepsPerBar

export type LadderBar = { rating: number; players: number; colour: string }
export type LadderTier = { name: string; colour: string; share: number; from: number; to: number }

export function ladderCounts(region: RegionChoice): number[] {
  if (region !== 'all') {
    return stats.ladder[region]
  }

  return stats.ladder.EU.map((_, step) => statsRegions.reduce((sum, key) => sum + (stats.ladder[key][step] ?? 0), 0))
}

export function tierAt(rating: number): (typeof ratingBands)[number] {
  return ratingBands.find((band) => rating >= band.rating) ?? { name: 'Tin', rating: 0, colour: '#4f9d69' }
}

export function ladderBars(counts: number[]): LadderBar[] {
  return Array.from({ length: Math.ceil(counts.length / stepsPerBar) }, (_, bar) => {
    const first = bar * stepsPerBar
    const players = counts.slice(first, first + stepsPerBar).reduce((sum, count) => sum + count, 0)
    const rating = lowestRating + first * ratingStep

    return { rating, players, colour: tierAt(rating + ratingStep).colour }
  })
}

// the part of the ladder at or above a rating
export function shareAbove(counts: number[], rating: number): number {
  const total = counts.reduce((sum, count) => sum + count, 0)
  const firstStep = Math.max(0, Math.floor((rating - lowestRating) / ratingStep))

  return counts.slice(firstStep).reduce((sum, count) => sum + count, 0) / total
}

export function ladderTiers(counts: number[]): LadderTier[] {
  const highestRating = lowestRating + counts.length * ratingStep

  return ratingBands
    .map((band, index) => {
      const from = Math.max(band.rating, lowestRating)
      const to = ratingBands[index - 1]?.rating ?? highestRating

      return {
        name: band.name,
        colour: band.colour,
        from,
        to,
        share: shareAbove(counts, from) - shareAbove(counts, to),
      }
    })
    .reverse()
}

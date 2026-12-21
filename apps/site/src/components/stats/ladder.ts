import { ratingBands } from '../player/player-format'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'

export const lowestRating = 700
const ratingStep = 10
const stepsPerBar = 2
export const ratingPerBar = ratingStep * stepsPerBar

export type LadderBar = { rating: number; players: number; colour: string }
export type LadderTier = { name: string; colour: string; players: number; from: number; to: number }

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

export function playerCount(counts: number[]): number {
  return counts.reduce((sum, count) => sum + count, 0)
}

export function playersAbove(counts: number[], rating: number): number {
  const firstStep = Math.max(0, Math.floor((rating - lowestRating) / ratingStep))

  return playerCount(counts.slice(firstStep))
}

export function medianRating(counts: number[]): number {
  const half = playerCount(counts) / 2
  let seen = 0

  const middleStep = counts.findIndex((count) => {
    seen += count

    return seen >= half
  })

  return lowestRating + middleStep * ratingStep
}

export function gamesPerPlayer(region: RegionChoice): number {
  const regions: readonly RankedRegion[] = region === 'all' ? statsRegions : [region]
  const games = regions.reduce((sum, key) => sum + stats.ladderGames[key], 0)

  return Math.round(games / playerCount(ladderCounts(region)))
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
        players: playersAbove(counts, from) - playersAbove(counts, to),
      }
    })
    .reverse()
}

export function roundedShare(share: number): string {
  const value = share * 100

  if (value >= 10) {
    return `${Math.round(value)}%`
  }

  return value < 0.1 ? '<0.1%' : `${value.toFixed(1)}%`
}

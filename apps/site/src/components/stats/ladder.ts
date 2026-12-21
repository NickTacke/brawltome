import { ratingBands } from '../player/player-format'
import type { Ladder, LadderMode, RegionChoice } from './stats-data'
import { regionsIn, stats } from './stats-data'

const lowestRating = 200

// the few players below count in every share, but would only draw an empty stretch
export const chartStartRating = 700

const ratingStep = 10
const stepsPerBar = 2

export const ratingPerBar = ratingStep * stepsPerBar

export type LadderBar = { rating: number; players: number; colour: string }
export type LadderTier = { name: string; colour: string; players: number; winRate: number; from: number; to: number }

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function addUp(columns: number[][]): number[] {
  return (columns[0] ?? []).map((_, step) => sum(columns.map((column) => column[step] ?? 0)))
}

export function ladderOf(mode: LadderMode, region: RegionChoice): Ladder {
  const ladders = regionsIn(region).map((key) => stats.modes[mode][key])

  return {
    players: addUp(ladders.map(({ players }) => players)),
    games: addUp(ladders.map(({ games }) => games)),
    wins: addUp(ladders.map(({ wins }) => wins)),
  }
}

export function tierAt(rating: number): (typeof ratingBands)[number] {
  return ratingBands.find((band) => rating >= band.rating) ?? { name: 'Tin', rating: 0, colour: '#4f9d69' }
}

export function ladderBars({ players }: Ladder): LadderBar[] {
  const firstShown = stepOf(chartStartRating)

  return Array.from({ length: Math.ceil((players.length - firstShown) / stepsPerBar) }, (_, bar) => {
    const first = firstShown + bar * stepsPerBar
    const rating = lowestRating + first * ratingStep

    return {
      rating,
      players: sum(players.slice(first, first + stepsPerBar)),
      colour: tierAt(rating + ratingStep).colour,
    }
  })
}

function stepOf(rating: number): number {
  return Math.max(0, Math.floor((rating - lowestRating) / ratingStep))
}

export function playersFrom({ players }: Ladder, rating: number): number {
  return sum(players.slice(stepOf(rating)))
}

// the elo, to the nearest ten below, that a place on the ladder takes
export function ratingOfPlace({ players }: Ladder, place: number): number | null {
  let seen = 0

  for (let step = players.length - 1; step >= 0; step -= 1) {
    seen += players[step] ?? 0

    if (seen >= place) {
      return lowestRating + step * ratingStep
    }
  }

  return null
}

export function ladderTiers(ladder: Ladder): LadderTier[] {
  const highestRating = lowestRating + ladder.players.length * ratingStep

  return ratingBands
    .map((band, index) => {
      const from = Math.max(band.rating, lowestRating)
      const to = ratingBands[index - 1]?.rating ?? highestRating
      const within = (values: number[]) => sum(values.slice(stepOf(from), stepOf(to)))

      return {
        name: band.name,
        colour: band.colour,
        from,
        to,
        players: within(ladder.players),
        winRate: within(ladder.wins) / Math.max(within(ladder.games), 1),
      }
    })
    .reverse()
}

export function roundedShare(share: number): string {
  const value = share * 100

  if (value >= 10) {
    return `${Math.round(value)}%`
  }

  return value > 0 && value < 0.1 ? '<0.1%' : `${value.toFixed(1)}%`
}

import { ratingBands } from '../player/player-format'
import type { Ladders, RegionChoice } from './stats-regions'

type RegionLadder = Ladders['ladders'][number]
export type LadderMode = RegionLadder['mode']

// one entry per 10 elo from 200 up, the last one holds everyone above
export type Ladder = Pick<RegionLadder, 'players' | 'games' | 'wins'>

export const lowestRating = 200
const highestTypedRating = 3000

// the players below count in every share, but in 1v1 they would only draw an empty stretch
export const chartStartRating = 700

export const ratingStep = 10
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

export function ladderOf({ ladders }: Ladders, mode: LadderMode, choice: RegionChoice): Ladder {
  const shown = ladders.filter(({ mode: of, region }) => of === mode && (choice === 'all' || region === choice))

  return {
    players: addUp(shown.map(({ players }) => players)),
    games: addUp(shown.map(({ games }) => games)),
    wins: addUp(shown.map(({ wins }) => wins)),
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
  // the last step holds everyone above it too
  return sum(players.slice(Math.min(stepOf(rating), players.length - 1)))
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

const finestShare = 0.001

export function countsFromTop(shareFromHere: number): boolean {
  return shareFromHere <= 0.5
}

// a ladder has a place worth naming once a hundred is a small part of it
export const topPlace = 100
const fewestForTopPlace = 1000

export function hasTopPlace(total: number): boolean {
  return total >= fewestForTopPlace
}

// "top 86%" would sound like praise, so the lower half counts who is behind instead
export function placeText(playersFromHere: number, total: number, noun: 'players' | 'teams'): string {
  const shareFromHere = playersFromHere / total
  const shareBehind = 1 - shareFromHere

  if (playersFromHere <= 0) {
    return 'Above everyone'
  }

  if (playersFromHere === 1) {
    return `The top ${noun === 'teams' ? 'team' : 'player'}`
  }

  if (shareBehind < finestShare) {
    return `Bottom ${roundedShare(finestShare)}`
  }

  if (!countsFromTop(shareFromHere)) {
    return `Better than ${roundedShare(shareBehind)}`
  }

  return playersFromHere <= topPlace && hasTopPlace(total)
    ? `Top ${playersFromHere} ${noun}`
    : `Top ${roundedShare(Math.max(shareFromHere, finestShare))}`
}

export function typedRating(value: string): { draft: string; rating: number | null } {
  const digits = value.replaceAll(/\D/g, '').slice(0, 4)

  if (!digits) {
    return { draft: '', rating: null }
  }

  const rating = Math.min(Number(digits), highestTypedRating)

  // a first digit or two is still on its way to a rating
  return { draft: String(rating), rating: rating >= lowestRating ? rating : null }
}

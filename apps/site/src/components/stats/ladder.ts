import type { LadderModeContract, RegionLadderContract } from '@brawltome/contracts'
import { ratingBands } from '../player/player-format'
import type { Ladders, RankedRegion, RegionChoice } from './stats-regions'

export type Ladder = {
  // one entry per 10 elo from 200 up, the last one holds everyone above
  players: number[]
  // one entry per tier, in the order of ratingBands
  tierGames: number[]
  tierWins: number[]
}

type LadderOf = { mode: LadderModeContract; region: RankedRegion }

export type RegionLadder = Ladder & LadderOf

export const lowestRating = 200
const highestTypedRating = 3000

// the players below count in every share, but in 1v1 they would only draw an empty stretch
export const chartStartRating = 700

export const fewestForChart = 100
// the ladder only lists those past their first games
export const fewestGames = 10

const ratingStep = 10
const stepsPerBar = 2

// every ladder here has as many steps, so regions add up. the last one starts at 2490
const ladderSteps = 230

const ratingPerBar = ratingStep * stepsPerBar

export type LadderBar = { rating: number; players: number; colour: string }
export type LadderTier = { name: string; colour: string; players: number; winRate: number; from: number; to: number }

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function addUp(columns: number[][]): number[] {
  return (columns[0] ?? []).map((_, step) => sum(columns.map((column) => column[step] ?? 0)))
}

export function ladderOf({ ladders }: Ladders, mode: LadderModeContract, choice: RegionChoice): Ladder {
  const shown = ladders.filter(({ mode: of, region }) => of === mode && (choice === 'all' || region === choice))

  return {
    players: addUp(shown.map(({ players }) => players)),
    tierGames: addUp(shown.map(({ tierGames }) => tierGames)),
    tierWins: addUp(shown.map(({ tierWins }) => tierWins)),
  }
}

export function tierAt(rating: number): (typeof ratingBands)[number] {
  return ratingBands.find((band) => rating >= band.rating) ?? { name: 'Tin', rating: 0, colour: '#4f9d69' }
}

export function ladderBars({ players }: Pick<Ladder, 'players'>): LadderBar[] {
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

// how far along the chart a rating stands, from 0 to 1
export function chartPosition(rating: number, bars: LadderBar[]): number {
  return Math.min(Math.max((rating - chartStartRating) / (bars.length * ratingPerBar), 0), 1)
}

function stepOf(rating: number): number {
  return Math.max(0, Math.floor((rating - lowestRating) / ratingStep))
}

export function playersFrom({ players }: Pick<Ladder, 'players'>, rating: number): number {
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

function tierRanges(steps: number) {
  const highestRating = lowestRating + steps * ratingStep

  return ratingBands.map(({ name, colour, rating }, index) => ({
    name,
    colour,
    from: Math.max(rating, lowestRating),
    to: ratingBands[index - 1]?.rating ?? highestRating,
  }))
}

function sumPerTier(values: number[]): number[] {
  return tierRanges(values.length).map(({ from, to }) => sum(values.slice(stepOf(from), stepOf(to))))
}

type RatingSteps = RegionLadderContract['steps']

// a ladder from the api goes from its own lowest rating to its own highest
function sumPerStep(steps: RatingSteps, count: 'players' | 'games' | 'wins'): number[] {
  const totals = Array.from({ length: ladderSteps }, () => 0)

  for (const step of steps) {
    totals[Math.min(stepOf(step.rating), ladderSteps - 1)] += step[count]
  }

  return totals
}

// games and wins are only shown per tier, and every step of them would be a third of the page's weight
export function regionLadderOf({ mode, region }: LadderOf, steps: RatingSteps): RegionLadder {
  return {
    mode,
    region,
    players: sumPerStep(steps, 'players'),
    tierGames: sumPerTier(sumPerStep(steps, 'games')),
    tierWins: sumPerTier(sumPerStep(steps, 'wins')),
  }
}

export function ladderTiers({ players, tierGames, tierWins }: Ladder): LadderTier[] {
  const tierPlayers = sumPerTier(players)

  return tierRanges(players.length)
    .map((range, index) => ({
      ...range,
      players: tierPlayers[index] ?? 0,
      winRate: (tierWins[index] ?? 0) / Math.max(tierGames[index] ?? 0, 1),
    }))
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
export function shareText(shareFromHere: number): string {
  return countsFromTop(shareFromHere)
    ? `Top ${roundedShare(Math.max(shareFromHere, finestShare))}`
    : `Better than ${roundedShare(Math.max(1 - shareFromHere, finestShare))}`
}

export function placeText(playersFromHere: number, total: number, noun: 'players' | 'teams'): string {
  const shareFromHere = playersFromHere / total
  const shareBehind = 1 - shareFromHere

  if (playersFromHere <= 0) {
    return 'Above everyone'
  }

  if (playersFromHere === 1) {
    return 'Top 1'
  }

  if (shareBehind < finestShare) {
    return `Bottom ${roundedShare(finestShare)}`
  }

  return playersFromHere <= topPlace && hasTopPlace(total) ? `Top ${playersFromHere} ${noun}` : shareText(shareFromHere)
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

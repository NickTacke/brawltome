import type { PublishedLeaderboardIdentity } from './leaderboard-publication'
import type { RegionalLeaderboardScope } from './leaderboard-source'

export type BoardFind = { name: string; place: number | null; rating: number | null }

export type FoundRow = {
  standing: number
  region: RegionalLeaderboardScope
  rating: number
  identity: PublishedLeaderboardIdentity
}

const lowestFourDigitNumber = 1_000

// four digits are a rating and fewer are a place, unless a # says place. either can be part of a name too
export function parseBoardFind(text: string): BoardFind {
  const number = /^(#?)(\d{1,4})$/.exec(text)

  if (!number) {
    return { name: text, place: null, rating: null }
  }

  const value = Number(number[2])
  const isRating = number[1] === '' && value >= lowestFourDigitNumber

  return { name: text, place: isRating ? null : value, rating: isRating ? value : null }
}

import { z } from './zod'

// what somebody typed to find a row on a board
export const boardFindTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  // postgres refuses the character in any text
  .refine((text) => !text.includes('\0'), 'Must not contain a NUL character')

export type RankedBoardFind = { name: string; place: number | null; rating: number | null }

const lowestFourDigitNumber = 1_000

// four digits are a rating and fewer are a place, unless a # says place. either can be part of a name too
export function parseRankedBoardFind(text: string): RankedBoardFind {
  const number = /^(#?)(\d{1,4})$/.exec(text)

  if (!number) {
    return { name: text, place: null, rating: null }
  }

  const value = Number(number[2])
  const isRating = number[1] === '' && value >= lowestFourDigitNumber

  return { name: text, place: isRating ? null : value, rating: isRating ? value : null }
}

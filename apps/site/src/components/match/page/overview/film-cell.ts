import type { SummaryPlayer } from '@brawltome/contracts'
import type { Clip } from '../clips/clip'

// the number of a fact, with the few words it needs: `KO at 231`, `14 of 33`
export type CellDetail = { before?: string; figure: string; after?: string }

// one fact of the strip under the film, and the moment that shows it
export type FilmCell = {
  key: string
  // somebody else it is about: who went out, who hit, who was hit
  face: SummaryPlayer | null
  weapon: string | null
  title: string
  detail: CellDetail | null
  // how much of a whole it is, drawn as a line; null where that says nothing
  share: number | null
  // null for a fact with nothing to play
  clip: Clip | null
}

// more facts than this are a table
export const mostCells = 6

// the moments of a strip to play in the replay. the hits of one string share theirs, and so do moves
// that only landed together
export function clipsOf(cells: FilmCell[]): Clip[] {
  return [...new Set(cells.flatMap(({ clip }) => clip ?? []))]
}

import { everyRegion } from '@brawltome/contracts'
import type { LegendLook, LegendStanding } from '@brawltome/player'

// V1 leaves out some legends with fewer games, so a board from below this would miss players
export const boardGamesFloor = 10

// a player on one legend, and the look its numbers are from
export type BoardStanding = LegendStanding & { look: Omit<LegendLook, 'legends'> }

export type LegendBoards = ReadonlyMap<number, readonly BoardStanding[]>

export type BoardPage = { players: number; pages: number; standings: Array<BoardStanding & { place: number }> }

// the id keeps players with the same ratings in the same order on every page
function byRating(left: BoardStanding, right: BoardStanding): number {
  return (
    right.rating - left.rating || right.peakRating - left.peakRating || left.look.brawlhallaId - right.look.brawlhallaId
  )
}

export function legendBoards(looks: readonly LegendLook[]): LegendBoards {
  const standings = looks.flatMap(({ legends, ...look }) => legends.map((legend) => ({ ...legend, look })))

  return Map.groupBy(standings.toSorted(byRating), ({ legendId }) => legendId)
}

type PageInput = { region: string; page: number; pageSize: number }

// places count within the region, so everybody's is 1 to the number of players
export function boardPage(board: readonly BoardStanding[], { region, page, pageSize }: PageInput): BoardPage {
  const listed = region === everyRegion ? board : board.filter(({ look }) => look.region === region)
  const start = (page - 1) * pageSize

  return {
    players: listed.length,
    pages: Math.ceil(listed.length / pageSize),
    standings: listed
      .slice(start, start + pageSize)
      .map((standing, index) => ({ ...standing, place: start + index + 1 })),
  }
}

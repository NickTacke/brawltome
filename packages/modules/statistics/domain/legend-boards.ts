import type { RankedBoardFind } from '@brawltome/contracts'
import { everyRegion } from '@brawltome/contracts'
import type { LegendLook, LegendStanding } from '@brawltome/player'

// V1 leaves out some legends with fewer games, so a board from below this would miss players
export const boardGamesFloor = 10

// a player on one legend, and the look its numbers are from
export type BoardStanding = LegendStanding & { look: Omit<LegendLook, 'legends'> }

export type LegendBoards = ReadonlyMap<number, readonly BoardStanding[]>

export type PlacedStanding = BoardStanding & { place: number }
export type BoardPage = { players: number; pages: number; standings: PlacedStanding[] }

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

// places count within the region, so everybody's is 1 to the number of players
function regionBoard(board: readonly BoardStanding[], region: string): PlacedStanding[] {
  const listed = region === everyRegion ? board : board.filter(({ look }) => look.region === region)

  return listed.map((standing, index) => ({ ...standing, place: index + 1 }))
}

type PageInput = { region: string; page: number; pageSize: number }

export function boardPage(board: readonly BoardStanding[], { region, page, pageSize }: PageInput): BoardPage {
  const listed = regionBoard(board, region)
  const start = (page - 1) * pageSize

  return {
    players: listed.length,
    pages: Math.ceil(listed.length / pageSize),
    standings: listed.slice(start, start + pageSize),
  }
}

export type PlayerPlace = BoardStanding & { rank: { region: number; global: number } }

function placeOnBoard(board: readonly BoardStanding[], brawlhallaId: number): PlayerPlace | null {
  const index = board.findIndex(({ look }) => look.brawlhallaId === brawlhallaId)
  const standing = board[index]

  if (!standing) {
    return null
  }

  const betterInRegion = board.slice(0, index).filter(({ look }) => look.region === standing.look.region)

  return { ...standing, rank: { region: betterInRegion.length + 1, global: index + 1 } }
}

// where a player stands on the board of each of their legends, best place first
export function placesOfPlayer(boards: LegendBoards, brawlhallaId: number): PlayerPlace[] {
  const places = [...boards.values()].flatMap((board) => placeOnBoard(board, brawlhallaId) ?? [])

  return places.toSorted((left, right) => left.rank.global - right.rank.global || right.rating - left.rating)
}

type FindInput = { region: string; find: RankedBoardFind; namedIds: ReadonlySet<number>; limit: number }

// the row at the asked place or rating first, then names from the top of the board down. a rating nobody has gives the
// first row below it
export function findOnBoard(
  board: readonly BoardStanding[],
  { region, find, namedIds, limit }: FindInput,
): PlacedStanding[] {
  const listed = regionBoard(board, region)

  const numbered = listed.find(
    ({ place, rating }) => place === find.place || (find.rating !== null && rating <= find.rating),
  )

  const named = listed.filter((standing) => standing !== numbered && namedIds.has(standing.look.brawlhallaId))

  return [...(numbered ? [numbered] : []), ...named].slice(0, limit)
}

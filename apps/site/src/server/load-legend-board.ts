import type { LegendPlayerContract } from '@brawltome/contracts'
import {
  leaderboardRegionSchema,
  legendPlayersAnswerSchema,
  legendPlayersFindSchema,
  legendPlayersPageSize,
  mainLegendKey,
} from '@brawltome/contracts'
import type { BoardRegion } from '../components/home/home-filters'
import type { BoardEntry } from '../components/leaderboard/board-row'
import type { BoardPage } from '../components/leaderboard/leaderboard-search'
import { readApi } from './api'
import { withLastSkins } from './last-skins'
import { readOptional } from './optional-read'

type LegendBoard = { legend: string; region: BoardRegion }

function legendPlayersPath({ legend }: LegendBoard): string {
  return `/legends/${encodeURIComponent(legend)}/players`
}

function boardEntryOf(standing: LegendPlayerContract): BoardEntry {
  const { place, player, region, rating, peakRating, wins, games, oneVsOne } = standing
  const { brawlhallaId, name, guild } = player

  return {
    standing: place,
    sourceRank: place,
    region: leaderboardRegionSchema.parse(region),
    rating,
    peakRating,
    wins,
    losses: games - wins,
    games,
    tier: oneVsOne.tier,
    ownRating: oneVsOne.rating,
    identity: {
      type: 'one-vs-one-player',
      player: {
        brawlhallaId,
        name: name ?? `Player ${brawlhallaId}`,
        bestLegendNameKey: mainLegendKey(player),
        guild,
      },
    },
  }
}

// two players with far more games than the rest would leave every other bar short
function gamesOfFullBar(entries: BoardEntry[]): number {
  const mostFirst = entries.map(({ games }) => games).toSorted((left, right) => right - left)

  return mostFirst[2] ?? mostFirst[0] ?? 0
}

type LegendBoardRows = { entries: BoardEntry[]; totalRows: number }

async function readLegendBoardRows(board: LegendBoard, page: number): Promise<LegendBoardRows> {
  const path = `${legendPlayersPath(board)}?region=${board.region}&page=${page}`
  const description = `load legend board page ${page} for ${board.legend} ${board.region}`
  const { players, standings } = await readApi(path, legendPlayersAnswerSchema, description)

  return { entries: await withLastSkins(standings.map(boardEntryOf)), totalRows: players }
}

// the bars of every page are drawn on the scale of the first one, so they can be compared
async function readLegendBoardPage(board: LegendBoard, page: number): Promise<BoardPage> {
  const asked = readLegendBoardRows(board, page)
  const [rows, firstRows] = await Promise.all([asked, page === 1 ? asked : readLegendBoardRows(board, 1)])

  return { ...rows, pageSize: legendPlayersPageSize, highGames: gamesOfFullBar(firstRows.entries) }
}

// null on a failed read, so the page still shows its filters
export function loadLegendBoardPage(board: LegendBoard, page: number): Promise<BoardPage | null> {
  return readOptional(() => readLegendBoardPage(board, page), null)
}

export async function readLegendBoardFind(
  board: LegendBoard,
  text: string,
  options: { timeoutMs: number },
): Promise<BoardEntry[]> {
  const path = `${legendPlayersPath(board)}/find?region=${board.region}&text=${encodeURIComponent(text)}`
  const standings = await readApi(path, legendPlayersFindSchema, 'find on legend board', options)

  return withLastSkins(standings.map(boardEntryOf))
}

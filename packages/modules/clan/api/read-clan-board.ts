import type { ClanBoardContract, ClanBoardFindContract, ClanBoardOrder } from '@brawltome/contracts'
import { clanBoardFindCount } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import type { ClanBoardRow } from '../db/read-clan-board'
import { findOnClanBoard, readClanBoardPage } from '../db/read-clan-board'
import { parseBoardFind } from '../domain/board-find'
import { tierOfClan } from '../domain/clan-tier'

type ClanBoardEntry = ClanBoardContract['entries'][number]

const clanBoardPageSize = 30

function toTopPlayer(row: ClanBoardRow): ClanBoardEntry['topPlayer'] {
  if (row.topPlayerId === null || row.topRating === null) {
    return null
  }

  return { brawlhallaId: row.topPlayerId, name: row.topPlayerName, rating: row.topRating, legend: row.topLegend }
}

function toEntry(row: ClanBoardRow): ClanBoardEntry {
  const { place, clanId, clanName, memberCount, weekRank, previousWeekRank } = row
  const { lastWeekPoints, guildPoints, lifetimeXp, averageRating } = row
  const { valhallan, diamond, platinum, gold, silverOrLower } = row

  return {
    place,
    clanId,
    clanName,
    ...tierOfClan(row.clanXp),
    memberCount,
    weekRank,
    previousWeekRank,
    lastWeekPoints,
    guildPoints,
    lifetimeXp,
    averageRating,
    ranks: { valhallan, diamond, platinum, gold, silverOrLower },
    topPlayer: toTopPlayer(row),
  }
}

export async function readClanBoard(
  database: Database,
  { order, page }: { order: ClanBoardOrder; page: number },
): Promise<ClanBoardContract> {
  const { totalRows, rows } = await readClanBoardPage(database, { order, page, pageSize: clanBoardPageSize })

  return { page, pageSize: clanBoardPageSize, totalRows, entries: rows.map(toEntry) }
}

export async function findClansOnBoard(
  database: Database,
  { order, text }: { order: ClanBoardOrder; text: string },
): Promise<ClanBoardFindContract> {
  const rows = await findOnClanBoard(database, { order, find: parseBoardFind(text), limit: clanBoardFindCount })

  return rows.map((row) => ({ ...toEntry(row), page: Math.ceil(row.position / clanBoardPageSize) }))
}

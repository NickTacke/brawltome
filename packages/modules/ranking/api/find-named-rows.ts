import type { LeaderboardFindOutput } from '@brawltome/contracts'
import { leaderboardFindCount, leaderboardFindOutputSchema } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import type { PlayerReferenceQueries } from '@brawltome/player'
import { findPlayersNamed } from '@brawltome/player'
import { findOnBoard, readNewestBoard } from '../db/find-on-board'
import { parseBoardFind } from '../domain/board-find'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { LeaderboardMode } from '../domain/leaderboard-source'
import { enrichLeaderboardEntries } from './enrich-leaderboard-entries'

type FindInput = { mode: LeaderboardMode; region: LeaderboardScope; text: string }

export async function findNamedRows(
  sql: Sql,
  references: PlayerReferenceQueries,
  { mode, region, text }: FindInput,
): Promise<LeaderboardFindOutput> {
  const board = await readNewestBoard(sql, { mode, region })

  if (!board) {
    return []
  }

  // the board keeps the name a player had when it was scanned, and the page shows their current one
  const namedIds = await findPlayersNamed(sql, { text, among: board.brawlhallaIds })

  const rows = await findOnBoard(sql, {
    snapshotId: board.snapshotId,
    find: parseBoardFind(text),
    namedIds,
    limit: leaderboardFindCount,
  })

  const named = await enrichLeaderboardEntries(leaderboardFindOutputSchema.parse(rows), references)

  return leaderboardFindOutputSchema.parse(named)
}

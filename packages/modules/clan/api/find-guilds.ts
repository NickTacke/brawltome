import type { ClanBoardOrder, FoundGuildsContract } from '@brawltome/contracts'
import { maxFoundGuilds } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { findOnClanBoard } from '../db/read-clan-board'
import { parseBoardFind } from '../domain/board-find'
import { mapGuild } from './map-guild'

export async function findGuilds(
  database: Database,
  { order, text }: { order: ClanBoardOrder; text: string },
): Promise<FoundGuildsContract> {
  const find = parseBoardFind(text)
  const rows = await findOnClanBoard(database, { order, find, limit: maxFoundGuilds, now: new Date() })

  return rows.map((row) => ({ place: row.place, position: row.position, guild: mapGuild(row) }))
}

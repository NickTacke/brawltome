import type { GuildStanding } from './load-guild-board'
import { loadGuildBoard } from './load-guild-board'

const topGuildCount = 5

// null on a failed read, so the rest of Home still shows
export async function loadTopGuilds(): Promise<GuildStanding[] | null> {
  const board = await loadGuildBoard('allTime', 1)

  return board?.standings.slice(0, topGuildCount) ?? null
}

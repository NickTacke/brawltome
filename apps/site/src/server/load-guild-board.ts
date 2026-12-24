import type { ClanBoardFindContract, ClanBoardOrder, GuildsAnswerContract } from '@brawltome/contracts'
import { clanBoardFindSchema, guildsAnswerSchema, mainLegendKey } from '@brawltome/contracts'
import { guildBoardPageSize } from '../components/guilds/guild-board-search'
import { fixEncoding } from '../lib'
import { readApi } from './api'
import { readOptional } from './optional-read'
import { logFailure } from './telemetry'

type PublicStanding = GuildsAnswerContract['standings'][number]

export type GuildStanding = PublicStanding & {
  // the key of the best player's picture, worked out here to keep the game data out of the browser bundle
  bestPlayerLegend: string | null
}

export type GuildBoardPage = Pick<GuildsAnswerContract, 'guilds'> & { standings: GuildStanding[] }

export type FoundGuild = {
  id: number
  name: string
  tier: number
  place: number
  // the page of the board it is on
  page: number
  // the number the board is ranked by
  value: number | null
}

// a short limit, the visitor is waiting with the field open
const findTimeoutMs = 5_000

function withLegend({ place, guild }: PublicStanding): GuildStanding {
  const { bestPlayer } = guild.oneVsOne

  return { place, guild, bestPlayerLegend: bestPlayer && mainLegendKey(bestPlayer) }
}

// null on a failed read, so the page still shows its controls
export async function loadGuildBoard(order: ClanBoardOrder, page: number): Promise<GuildBoardPage | null> {
  const path = `/guilds?order=${order}&page=${page}&perPage=${guildBoardPageSize}`
  const description = `load guild board page ${page} by ${order}`
  const board = await readOptional(() => readApi(path, guildsAnswerSchema, description), null)

  return board && { guilds: board.guilds, standings: board.standings.map(withLegend) }
}

function toFoundGuild(guild: ClanBoardFindContract[number], order: ClanBoardOrder): FoundGuild {
  const values: Record<ClanBoardOrder, string | number | null> = {
    lastWeek: guild.lastWeekPoints,
    allTime: guild.guildPoints,
    xp: guild.lifetimeXp,
    averageElo: guild.averageRating,
  }

  const value = values[order]

  return {
    id: guild.clanId,
    name: fixEncoding(guild.clanName),
    tier: guild.tier,
    place: guild.place,
    page: guild.page,
    value: value === null ? null : Number(value),
  }
}

export async function loadGuildFind(order: ClanBoardOrder, text: string): Promise<FoundGuild[]> {
  const path = `/clans/board/find?order=${order}&text=${encodeURIComponent(text)}`

  try {
    const found = await readApi(path, clanBoardFindSchema, 'find on guild board', { timeoutMs: findTimeoutMs })

    return found.map((guild) => toFoundGuild(guild, order))
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.guild_find.load_failed', error)

    throw new Error('guild find failed')
  }
}

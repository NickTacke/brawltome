import type { ClanBoardOrder, FoundGuildsContract, GuildsAnswerContract } from '@brawltome/contracts'
import { foundGuildsSchema, guildsAnswerSchema, mainLegendKey } from '@brawltome/contracts'
import { guildBoardPageSize } from '../components/guilds/guild-board-search'
import { readApi } from './api'
import type { LastSkins } from './last-skins'
import { readLastSkins } from './last-skins'
import { readOptional } from './optional-read'
import { logFailure } from './telemetry'

type PublicStanding = GuildsAnswerContract['standings'][number]

export type GuildStanding = PublicStanding & {
  // the key of the best player's picture, worked out here to keep the game data out of the browser bundle
  bestPlayerLegend: string | null
  // worn last on that legend
  bestPlayerSkinId: number | null
}

export type GuildBoardPage = Pick<GuildsAnswerContract, 'guilds'> & { standings: GuildStanding[] }

export type FoundGuild = FoundGuildsContract[number]

// a short limit, the visitor is waiting with the field open
const findTimeoutMs = 5_000

function withLegend({ place, guild }: PublicStanding, lastSkinOf: LastSkins): GuildStanding {
  const { bestPlayer } = guild.oneVsOne
  const bestPlayerLegend = bestPlayer && mainLegendKey(bestPlayer)
  const bestPlayerSkinId = bestPlayer && lastSkinOf(bestPlayer.brawlhallaId, bestPlayerLegend)

  return { place, guild, bestPlayerLegend, bestPlayerSkinId }
}

// null on a failed read, so the page still shows its controls
export async function loadGuildBoard(order: ClanBoardOrder, page: number): Promise<GuildBoardPage | null> {
  const path = `/guilds?order=${order}&page=${page}&perPage=${guildBoardPageSize}`
  const description = `load guild board page ${page} by ${order}`
  const board = await readOptional(() => readApi(path, guildsAnswerSchema, description), null)

  if (!board) {
    return null
  }

  const { guilds, standings } = board
  const bestPlayers = standings.flatMap(({ guild }) => guild.oneVsOne.bestPlayer ?? [])
  const lastSkinOf = await readLastSkins(bestPlayers.map(({ brawlhallaId }) => brawlhallaId))

  return { guilds, standings: standings.map((standing) => withLegend(standing, lastSkinOf)) }
}

export async function loadGuildFind(order: ClanBoardOrder, text: string): Promise<FoundGuild[]> {
  const path = `/clans/board/find?order=${order}&text=${encodeURIComponent(text)}`

  try {
    return await readApi(path, foundGuildsSchema, 'find on guild board', { timeoutMs: findTimeoutMs })
  } catch (error) {
    // the message reaches the browser, so the detail only goes to the server log
    logFailure('site.guild_find.load_failed', error)

    throw new Error('guild find failed')
  }
}

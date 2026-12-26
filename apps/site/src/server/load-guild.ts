import type { GuildDetailContract, PlayerContract } from '@brawltome/contracts'
import { guildAnswerSchema, mainLegendKey } from '@brawltome/contracts'
import type { MemberSummary } from '../components/guild/roster'
import { ApiAnswerError, readApi } from './api'
import type { LastSkins } from './last-skins'
import { readLastSkins } from './last-skins'
import { readManyPlayers } from './read-players'
import { logFailure } from './telemetry'

export type GuildPage = {
  guild: GuildDetailContract
  summaries: MemberSummary[]
  // false when a part of the members failed, statistics from part of a roster would look complete and be wrong
  hasAllSummaries: boolean
  // one clock for anything that depends on the time, so the server render and hydration can't disagree
  loadedAt: string
}

// null for a guild we never saw. thrown messages reach the page's html, so the detail only goes to the server log
async function readGuild(guildId: number): Promise<GuildDetailContract | null> {
  try {
    const { guild } = await readApi(`/guilds/${guildId}`, guildAnswerSchema, `load guild ${guildId}`)

    return guild
  } catch (error) {
    if (error instanceof ApiAnswerError && error.status === 404) {
      return null
    }

    logFailure('site.guild.load_failed', error)

    throw new Error(`load guild ${guildId}: the guild could not be read`)
  }
}

// the page only gets what it shows, an answer also has every 2v2 team of a member
function toSummary(player: PlayerContract, lastSkinOf: LastSkins): MemberSummary {
  const { oneVsOne } = player.ranked
  const mainLegend = mainLegendKey(player)

  return {
    brawlhallaId: player.brawlhallaId,
    rating: oneVsOne?.rating ?? null,
    wins: oneVsOne?.wins ?? 0,
    games: oneVsOne?.games ?? 0,
    seenAt: oneVsOne?.seenAt ?? null,
    mainLegend,
    lastSkinId: lastSkinOf(player.brawlhallaId, mainLegend),
  }
}

export async function loadGuild(guildId: number): Promise<GuildPage | null> {
  const guild = await readGuild(guildId)

  if (!guild) {
    return null
  }

  const memberIds = guild.members.map((member) => member.brawlhallaId)

  const [{ players, hasAllPlayers }, lastSkinOf] = await Promise.all([
    readManyPlayers(memberIds, `load members of guild ${guildId}`),
    readLastSkins(memberIds),
  ])

  return {
    guild,
    summaries: players.map((player) => toSummary(player, lastSkinOf)),
    hasAllSummaries: hasAllPlayers,
    loadedAt: new Date().toISOString(),
  }
}

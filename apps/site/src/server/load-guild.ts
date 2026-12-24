import type { ClanProfileContract, ClanStandingContract, PlayerContract } from '@brawltome/contracts'
import { clanProfileSchema, clanStandingSchema, mainLegendKey } from '@brawltome/contracts'
import type { MemberSummary } from '../components/guild/roster'
import { readApi } from './api'
import { optionalRead, readOptional } from './optional-read'
import { readManyPlayers } from './read-players'
import { logFailure } from './telemetry'

export type GuildPage = {
  clan: ClanProfileContract
  standing: ClanStandingContract | null
  summaries: MemberSummary[]
  // false when a part of the members failed, statistics from part of a roster would look complete and be wrong
  hasAllSummaries: boolean
  // one clock for anything that depends on the time, so the server render and hydration can't disagree
  loadedAt: string
}

// thrown messages reach the page's html, so the detail only goes to the server log
async function readProfile(guildId: number): Promise<ClanProfileContract | null> {
  try {
    return await readApi(`/clans/${guildId}`, clanProfileSchema.nullable(), `load guild ${guildId}`)
  } catch (error) {
    logFailure('site.guild.load_failed', error)

    throw new Error(`load guild ${guildId}: the guild could not be read`)
  }
}

function readStanding(guildId: number): Promise<ClanStandingContract | null> {
  const description = `load standing for guild ${guildId}`

  return readOptional(
    () => readApi(`/clans/${guildId}/standing`, clanStandingSchema.nullable(), description, optionalRead),
    null,
  )
}

// the page only gets what it shows, an answer also has every 2v2 team of a member
function toSummary(player: PlayerContract): MemberSummary {
  const { oneVsOne } = player.ranked

  return {
    brawlhallaId: player.brawlhallaId,
    rating: oneVsOne?.rating ?? null,
    wins: oneVsOne?.wins ?? 0,
    games: oneVsOne?.games ?? 0,
    seenAt: oneVsOne?.seenAt ?? null,
    mainLegend: mainLegendKey(player),
  }
}

export async function loadGuild(guildId: number): Promise<GuildPage | null> {
  const clan = await readProfile(guildId)

  if (!clan) {
    return null
  }

  const memberIds = clan.members.map((member) => member.brawlhallaId)

  const [standing, { players, hasAllPlayers }] = await Promise.all([
    readStanding(guildId),
    readManyPlayers(memberIds, `load members of guild ${guildId}`),
  ])

  return {
    clan,
    standing,
    summaries: players.map(toSummary),
    hasAllSummaries: hasAllPlayers,
    loadedAt: new Date().toISOString(),
  }
}

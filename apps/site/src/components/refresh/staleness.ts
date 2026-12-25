import type { GuildDetailContract } from '@brawltome/contracts'
import type { PlayerData } from '../../server/load-player'

// the api refreshes a guild after an hour, see clanRefreshTtlMs in packages/modules/clan/refresh/refresh-plan.ts
const guildFreshForMs = 60 * 60 * 1_000

function isNewer(after: string | null | undefined, before: string | null | undefined): boolean {
  if (!after) {
    return false
  }

  return !before || Date.parse(after) > Date.parse(before)
}

// the api works out freshness when it reads a player, so a section is stale unless it said fresh
export function isPlayerStale(player: PlayerData): boolean {
  return player.currentSeason?.freshness !== 'fresh' || player.career?.freshness !== 'fresh'
}

// every section that was stale in the baseline has a newer success now
export function isPlayerRefreshed(baseline: PlayerData, current: PlayerData): boolean {
  const before = { ranked: baseline.currentSeason, career: baseline.career }
  const after = { ranked: current.currentSeason, career: current.career }

  const isRankedDone =
    before.ranked?.freshness === 'fresh' || isNewer(after.ranked?.lastSuccessAt, before.ranked?.lastSuccessAt)

  const isCareerDone =
    before.career?.freshness === 'fresh' || isNewer(after.career?.lastSuccessAt, before.career?.lastSuccessAt)

  return isRankedDone && isCareerDone
}

function isOld(lastSuccessAt: string | null | undefined, now: Date): boolean {
  if (!lastSuccessAt) {
    return true
  }

  return now.getTime() - Date.parse(lastSuccessAt) > guildFreshForMs
}

// the times a guild and its members were seen
type SeenGuild = Pick<GuildDetailContract, 'seenAt' | 'membersSeenAt'>

export function isGuildStale(guild: SeenGuild, now: Date): boolean {
  return isOld(guild.seenAt, now) || isOld(guild.membersSeenAt, now)
}

// every section that was stale in the baseline has a newer success now
export function isGuildRefreshed(baseline: SeenGuild, current: SeenGuild, loadedAt: Date): boolean {
  const isGuildDone = !isOld(baseline.seenAt, loadedAt) || isNewer(current.seenAt, baseline.seenAt)

  const areMembersDone =
    !isOld(baseline.membersSeenAt, loadedAt) || isNewer(current.membersSeenAt, baseline.membersSeenAt)

  return isGuildDone && areMembersDone
}

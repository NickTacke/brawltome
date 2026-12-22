import type { Database } from '@brawltome/foundation'
import { lastWeekPoints } from './last-week-points'

type ClanStanding = {
  guildPointsRank: number | null
  lifetimeXpRank: number
  lastWeekPoints: string | null
  lastWeekRank: number | null
}

// null when the profile was never fetched. a rank is one more than the clans strictly above, so tied clans share it;
// one statement keeps every rank on one snapshot
export async function readClanStanding(database: Database, clanId: number): Promise<ClanStanding | null> {
  // a comparison with null matches no row, so without the case a clan with no guild points would rank first
  const [standing] = await database.sql<ClanStanding[]>`
    WITH last_week AS (${lastWeekPoints(database.sql)})
    SELECT
      CASE WHEN clan.guild_points IS NOT NULL THEN (
        SELECT count(*)::integer + 1 FROM clans.profiles AS rival WHERE rival.guild_points > clan.guild_points
      ) END AS "guildPointsRank",
      (
        SELECT count(*)::integer + 1 FROM clans.profiles AS rival WHERE rival.clan_lifetime_xp > clan.clan_lifetime_xp
      ) AS "lifetimeXpRank",
      week.points::text AS "lastWeekPoints",
      CASE WHEN week.points IS NOT NULL THEN (
        SELECT count(*)::integer + 1 FROM last_week AS rival WHERE rival.points > week.points
      ) END AS "lastWeekRank"
    FROM clans.profiles AS clan
    LEFT JOIN last_week AS week ON week.clan_id = clan.clan_id
    WHERE clan.clan_id = ${clanId}
  `

  return standing ?? null
}

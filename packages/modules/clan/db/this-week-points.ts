import type { Queryable } from '@brawltome/foundation'

// each clan's points of the week that started on this day: what it has now minus its snapshot of the week's start. a
// clan we haven't seen since the start isn't known yet and is left out, and so is one without a snapshot from before it,
// or whose points went down
export function thisWeekPoints(sql: Queryable, weekStarting: string) {
  return sql`
    SELECT clan.clan_id, clan.guild_points - opening.guild_points AS points
    FROM clans.weekly_snapshots AS opening
    JOIN clans.profiles AS clan USING (clan_id)
    JOIN clans.profile_state AS state USING (clan_id)
    CROSS JOIN (SELECT (${weekStarting}::date + time '09:00') AT TIME ZONE 'UTC' AS started_at) AS week
    WHERE opening.week_starting = ${weekStarting}::date
      AND opening.taken_at < week.started_at
      AND state.last_success_at >= week.started_at
      AND clan.guild_points >= opening.guild_points
  `
}

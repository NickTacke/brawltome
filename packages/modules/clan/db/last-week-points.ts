import type { Queryable } from '@brawltome/foundation'

// each clan's points of last week: the latest finished weekly snapshot minus the one seven days before it, which must
// have finished too. a clan missing either, or whose points went down (a reset rather than a week of play), is left
// out. no clan has any once the latest finished week is over 14 days old, so a stalled job never shows old numbers
export function lastWeekPoints(sql: Queryable) {
  return sql`
    SELECT latest.clan_id, latest.guild_points - earlier.guild_points AS points
    FROM (
      SELECT week_starting FROM clans.weekly_snapshot_runs
      WHERE completed_at IS NOT NULL AND week_starting >= (now() AT TIME ZONE 'UTC')::date - 14
      ORDER BY week_starting DESC
      LIMIT 1
    ) AS latest_week
    JOIN clans.weekly_snapshot_runs AS earlier_run
      ON earlier_run.week_starting = latest_week.week_starting - 7 AND earlier_run.completed_at IS NOT NULL
    JOIN clans.weekly_snapshots AS latest ON latest.week_starting = latest_week.week_starting
    JOIN clans.weekly_snapshots AS earlier
      ON earlier.clan_id = latest.clan_id AND earlier.week_starting = latest_week.week_starting - 7
    WHERE latest.guild_points >= earlier.guild_points
  `
}

import type { Queryable } from '@brawltome/foundation'

// each clan's points of the week the newest board ranks: its snapshot of the week's end minus the one seven days before
// it. a clan has them as soon as it is counted, while the others are still waiting. the earlier week must have finished,
// and a clan missing either snapshot, or whose points went down (a reset rather than a week of play), is left out. so is
// one counted once the next week has started, on Thursday at 09:00 UTC, whose points already hold some of that week
export function lastWeekPoints(sql: Queryable) {
  return sql`
    SELECT latest.clan_id, latest.guild_points - earlier.guild_points AS points
    FROM clans.weekly_snapshots AS latest
    JOIN clans.weekly_snapshot_runs AS earlier_run
      ON earlier_run.week_starting = latest.week_starting - 7 AND earlier_run.completed_at IS NOT NULL
    JOIN clans.weekly_snapshots AS earlier
      ON earlier.clan_id = latest.clan_id AND earlier.week_starting = earlier_run.week_starting
    WHERE latest.week_starting = (
        SELECT week_ending FROM clans.leaderboard_ranks ORDER BY collected_on DESC LIMIT 1
      )
      AND latest.taken_at < (latest.week_starting + time '09:00') AT TIME ZONE 'UTC'
      AND latest.guild_points >= earlier.guild_points
  `
}

const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE clans.leaderboard_ranks
  ADD COLUMN week_ending date;

UPDATE clans.leaderboard_ranks
SET week_ending = collected_on + 1 - ((extract(isodow FROM collected_on + 1)::integer + 3) % 7);

ALTER TABLE clans.weekly_snapshots
  ALTER COLUMN guild_points DROP NOT NULL;`

// a board read locks the ranks before the snapshots, so this does too. the last board of a Wednesday ranks the week that
// ends the next day, so it moves on a day before the others. the release before this one keeps working: it writes no null
// points and leaves week_ending empty
export const addRankedClanWeeks = {
  identity: 'clans/0009',
  predecessor: 'clans/0008',
  checksum: 'df483fc4ac287644f81b0302abeb627c76e7b506c9ad02b6766c545af1a6d107',
  sql,
} as const

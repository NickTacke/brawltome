const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE clans.weekly_snapshots
  ALTER COLUMN guild_points DROP NOT NULL;

ALTER TABLE clans.leaderboard_ranks
  ADD COLUMN week_ending date;

UPDATE clans.leaderboard_ranks
SET week_ending = collected_on + 1 - ((extract(isodow FROM collected_on + 1)::integer + 3) % 7);`

// the last board of a Wednesday ranks the week that ends the next day, so it moves on a day before the others. the
// release before this one keeps working: it writes no null points and leaves week_ending empty
export const addRankedClanWeeks = {
  identity: 'clans/0009',
  predecessor: 'clans/0008',
  checksum: 'ce13a23921132668cad4372ea8d14a0dd37df060cc51b97826222c5fdc1de6d9',
  sql,
} as const

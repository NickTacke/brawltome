const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE clans.leaderboard_ranks
  ADD COLUMN previous_rank integer CHECK (previous_rank > 0);`

// a nullable column only, so the release before this one runs unchanged against the migrated database
export const addClanPreviousRanks = {
  identity: 'clans/0007',
  predecessor: 'clans/0006',
  checksum: 'e64ec294170256738778c7f6f50d3721aebaba3acace26e0d753c5a81dd44443',
  sql,
} as const

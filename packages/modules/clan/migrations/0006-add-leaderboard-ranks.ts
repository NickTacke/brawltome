const sql = `SET LOCAL lock_timeout = '5s';

CREATE TABLE clans.leaderboard_ranks (
  collected_on date NOT NULL,
  clan_id integer NOT NULL REFERENCES clans.clans(clan_id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank > 0),
  PRIMARY KEY (collected_on, clan_id)
);`

// a new table only, so the release before this one runs unchanged against the migrated database
export const addClanLeaderboardRanks = {
  identity: 'clans/0006',
  predecessor: 'clans/0005',
  checksum: '4b9a736b271fa418f663c13c77c5532dd76bf4c4a191ede99031068cc5e6d926',
  sql,
} as const

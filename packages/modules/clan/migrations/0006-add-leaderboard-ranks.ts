const sql = `CREATE TABLE clans.leaderboard_ranks (
  collected_on date NOT NULL,
  clan_id integer NOT NULL REFERENCES clans.clans(clan_id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank > 0),
  PRIMARY KEY (collected_on, clan_id)
);`

// a new table only, so the release before this one runs unchanged against the migrated database
export const addClanLeaderboardRanks = {
  identity: 'clans/0006',
  predecessor: 'clans/0005',
  checksum: '081509dbae96703490120dece13addb6aa6cd489fe705f607b2e8d5bd5e7b84a',
  sql,
} as const

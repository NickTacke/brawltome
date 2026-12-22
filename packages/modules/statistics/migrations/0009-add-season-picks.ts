// what a player picked in one season, from their newest read. finished seasons stay, so the next one can be compared
// with them. a player whose reads all failed only has checked_at
const sql = `CREATE TABLE statistics.season_picks (
  season_starts_at timestamptz NOT NULL,
  brawlhalla_id integer NOT NULL,
  region text NOT NULL,
  checked_at timestamptz NOT NULL,
  observed_at timestamptz,
  rating integer,
  legends jsonb,
  PRIMARY KEY (season_starts_at, brawlhalla_id),
  CHECK (num_nulls(observed_at, rating, legends) IN (0, 3))
);`

export const addSeasonPicks = {
  identity: 'statistics/0009',
  predecessor: 'statistics/0008',
  checksum: '4f2567a8a1714ee08ab694555de1a6579dcf9a7355622c1307310abe0645b17e',
  sql,
} as const

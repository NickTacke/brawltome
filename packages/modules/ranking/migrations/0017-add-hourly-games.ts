// the games the players on each region's 1v1 board played in one hour, kept after the scans they came from are gone.
// scanned_minutes is how much time the games are from, usually the full sixty
const sql = `CREATE TABLE rankings.hourly_games (
  region text NOT NULL,
  hour_at timestamptz NOT NULL CHECK (hour_at = date_trunc('hour', hour_at, 'UTC')),
  games integer NOT NULL CHECK (games >= 0),
  scanned_minutes integer NOT NULL CHECK (scanned_minutes > 0),
  PRIMARY KEY (region, hour_at)
);`

export const addHourlyGames = {
  identity: 'rankings/0017',
  predecessor: 'rankings/0016',
  checksum: '33c93f043d69e1235acf26d7bfc9ad0e057f7d09379a07815510ea699cc63b10',
  sql,
} as const

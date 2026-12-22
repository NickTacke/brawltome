// one ladder as it stood at 13:00 utc on one day, so the day a season starts still belongs to the one before. a player's row in the observation tables is overwritten once they play in the
// next season, so without these a finished season can't be counted any more. the arrays have one entry per rating
// step, from lowest_rating up
const sql = `CREATE TABLE players.ladder_days (
  day date NOT NULL,
  mode text NOT NULL,
  region text NOT NULL,
  season integer NOT NULL CHECK (season > 0),
  lowest_rating integer NOT NULL CHECK (lowest_rating >= 0),
  rating_step integer NOT NULL CHECK (rating_step > 0),
  players integer[] NOT NULL,
  games integer[] NOT NULL,
  wins integer[] NOT NULL,
  PRIMARY KEY (day, mode, region),
  CHECK (cardinality(players) = cardinality(games) AND cardinality(players) = cardinality(wins))
);`

export const addLadderDays = {
  identity: 'players/0025',
  predecessor: 'players/0024',
  checksum: '56f14fff716354f9e49802525db20a1de2ac9e51861fcca517546d1937e0b9ee',
  sql,
} as const

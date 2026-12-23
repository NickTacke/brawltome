// every change of a standing on the ladders, where the observation tables only keep the newest. a team has its lower id
// first and the other two modes have 0 as the second one. starts with what the observation tables hold, which for a
// player who hasn't returned yet is still their last standing of the season before
const sql = `CREATE TABLE players.standing_history (
  observed_at timestamptz NOT NULL,
  brawlhalla_id_one integer NOT NULL CHECK (brawlhalla_id_one > 0),
  brawlhalla_id_two integer NOT NULL,
  rating integer NOT NULL CHECK (rating >= 0),
  peak_rating integer NOT NULL CHECK (peak_rating >= 0),
  wins integer NOT NULL CHECK (wins >= 0),
  games integer NOT NULL CHECK (games >= wins),
  mode text NOT NULL CHECK (mode IN ('1v1', '2v2', 'solo2v2')),
  region text NOT NULL CHECK (length(region) > 0),
  tier text CHECK (tier IS NULL OR length(tier) > 0),
  PRIMARY KEY (brawlhalla_id_one, brawlhalla_id_two, mode, observed_at),
  CHECK (CASE WHEN mode = '2v2' THEN brawlhalla_id_two > brawlhalla_id_one ELSE brawlhalla_id_two = 0 END)
);

INSERT INTO players.standing_history
  (observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, mode, region, tier)
SELECT observed_at, brawlhalla_id, 0, rating, peak_rating, wins, games, '1v1', region, tier
FROM players.leaderboard_ranked_observations
UNION ALL
SELECT observed_at, brawlhalla_id, 0, rating, peak_rating, wins, games, 'solo2v2', region, tier
FROM players.leaderboard_solo_queue_observations
UNION ALL
SELECT observed_at, brawlhalla_id_one, brawlhalla_id_two, rating, peak_rating, wins, games, '2v2', region, tier
FROM players.leaderboard_team_observations;`

export const addStandingHistory = {
  identity: 'players/0026',
  predecessor: 'players/0025',
  checksum: '3fa8b35c662d642ea157ad5d9350edac09c09bdcbecbe57fe08fcf20d03582c5',
  sql,
} as const

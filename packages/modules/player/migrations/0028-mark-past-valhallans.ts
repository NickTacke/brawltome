// V0 stops at Diamond, so the 1v1 seasons we only have from profile refreshes never said who ended them as Valhallan. the
// game gives the rank to the best of each region with 100 wins, so whoever ended above the best Diamond had it.
//
// that line is known for two seasons: 39 from the final boards, 42 from the ladder's last week. 40 and 41 use the one of
// season 39, the higher of the two everywhere. whoever is still on the ladder of season 42 already has the right rank
// there.
//
// it stays an estimate, because only today's regions are known: the profile's and the ladder's, with the higher line where
// they differ. on the season 42 ladder it finds 168 of 215 Valhallans and names 1 other; the missing ones had dropped
// under the line again.
//
// only the last reading of a season changes, like in season 39, with any other of the same games. the two hours a reset
// takes are left out, their readings can be of either season. imported history can't be changed, so its trigger is off for
// these rows and back on in the same transaction
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE players.ranked_rating_history DISABLE TRIGGER players_legacy_history_immutable;

WITH season (season, starts_at, ends_at) AS (
  VALUES
    (40, '2026-03-25T16:00:00Z'::timestamptz, '2026-06-24T14:00:00Z'::timestamptz),
    (41, '2026-06-24T16:00:00Z', '2026-09-30T14:00:00Z'),
    (42, '2026-09-30T16:00:00Z', '2026-12-16T14:00:00Z')
),
lowest_valhallan (region, season_39_rating, season_42_rating) AS (
  VALUES
    ('AUS', 2501, 2398),
    ('BRZ', 2497, 2434),
    ('EU', 2540, 2448),
    ('JPN', 2410, 2310),
    ('ME', 2407, 2301),
    ('SA', 2430, 2425),
    ('SEA', 2462, 2424),
    ('US-E', 2561, 2504),
    ('US-W', 2508, 2409)
),
final_reading AS (
  SELECT DISTINCT ON (season.season, history.brawlhalla_id)
    season.*, history.brawlhalla_id, history.rating, history.wins, history.games
  FROM season
  JOIN players.ranked_rating_history history
    ON history.recorded_at >= season.starts_at AND history.recorded_at < season.ends_at
  ORDER BY season.season, history.brawlhalla_id, history.recorded_at DESC, history.id DESC
)
UPDATE players.ranked_rating_history history
SET tier = 'Valhallan'
FROM final_reading final
JOIN players.ranked_profiles profile USING (brawlhalla_id)
LEFT JOIN players.leaderboard_ranked_observations observation USING (brawlhalla_id)
CROSS JOIN LATERAL (
  SELECT max(CASE final.season WHEN 42 THEN season_42_rating ELSE season_39_rating END) AS rating
  FROM lowest_valhallan
  WHERE region IN (profile.region, observation.region)
) lowest
WHERE history.brawlhalla_id = final.brawlhalla_id
  AND history.games = final.games
  AND history.recorded_at >= final.starts_at
  AND history.recorded_at < final.ends_at
  AND final.wins >= 100
  AND final.rating >= lowest.rating
  AND NOT (
    final.season = 42
    AND EXISTS (
      SELECT 1
      FROM players.standing_history ladder
      WHERE ladder.brawlhalla_id_one = final.brawlhalla_id
        AND ladder.brawlhalla_id_two = 0
        AND ladder.mode = '1v1'
        AND ladder.observed_at < '2026-12-16T16:00:00Z'
    )
  );

ALTER TABLE players.ranked_rating_history ENABLE TRIGGER players_legacy_history_immutable;`

export const markPastValhallans = {
  identity: 'players/0028',
  predecessor: 'players/0027',
  checksum: '2bd3755dbb61c51513bd73a4efee2e37f617b8af5af4590434f38bcf3856a136',
  sql,
} as const

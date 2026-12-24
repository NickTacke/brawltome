// one of the ratings imported from the old site isn't this player's: 4032 after 5212 games, a day after 1855 with 296
// and a day before 1840 with 297. of 13,597 seasons no other has one. imported history can't be changed, so its trigger
// is off for this row alone and back on in the same transaction
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE players.ranked_rating_history DISABLE TRIGGER players_legacy_history_immutable;

DELETE FROM players.ranked_rating_history
WHERE legacy_source_key = '8627'
  AND history_source = 'v2-legacy'
  AND brawlhalla_id = 116798009
  AND rating = 4032
  AND games = 5212;

ALTER TABLE players.ranked_rating_history ENABLE TRIGGER players_legacy_history_immutable;`

export const dropForeignLegacyReading = {
  identity: 'players/0027',
  predecessor: 'players/0026',
  checksum: '4f89b40f66294bc7346639e27aafe6c7990d3b73b6c1b31ad4c28595230049e3',
  sql,
} as const

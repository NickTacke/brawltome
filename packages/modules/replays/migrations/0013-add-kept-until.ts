// when a match nobody uploaded gives up its line and its art, unless somebody opens it before. the matches that are
// here already get 90 days, since who opened them was never kept; the release still serving during a deploy stores new
// ones with the default. the cleanup that reads it runs once a minute
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.matches
  ADD COLUMN kept_until timestamptz NOT NULL DEFAULT clock_timestamp() + interval '90 days';
ALTER TABLE replays.matches ALTER COLUMN kept_until SET DEFAULT clock_timestamp() + interval '7 days';

CREATE INDEX replays_matches_kept_until_idx ON replays.matches (kept_until) WHERE timeline_key IS NOT NULL;

INSERT INTO replays.maintenance (name, last_run_at) VALUES ('match-expiry', clock_timestamp());
`

export const addKeptUntil = {
  identity: 'replays/0013',
  predecessor: 'replays/0012',
  checksum: '447565e4e9871bc207822fdfb17baeed117df91827921e367a140ccd7a961663',
  requires: [],
  sql,
} as const

// when a match nobody uploaded gives up its line and its art, unless somebody opens it before. the matches that are
// here already get 90 days, since who opened them was never kept; the release still serving during a deploy stores new
// ones with the default. now() is one value for them all, so
// the table isn't written again. insights_key names the insights it keeps then. the cleanup that reads the column runs once a minute
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.matches
  ADD COLUMN kept_until timestamptz NOT NULL DEFAULT now() + interval '90 days',
  ADD COLUMN insights_key varchar(200);
ALTER TABLE replays.matches ALTER COLUMN kept_until SET DEFAULT clock_timestamp() + interval '7 days';

CREATE INDEX replays_matches_kept_until_idx ON replays.matches (kept_until) WHERE timeline_key IS NOT NULL;

INSERT INTO replays.maintenance (name, last_run_at) VALUES ('match-expiry', clock_timestamp());
`

export const addKeptUntil = {
  identity: 'replays/0013',
  predecessor: 'replays/0012',
  checksum: '22c91f4b6af0b7d2baa6714b9ae1e2587a69b028018a3ac6e6780a33bb8b8772',
  requires: [],
  sql,
} as const

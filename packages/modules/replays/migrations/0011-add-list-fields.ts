// what the match lists show and filter on, kept with the match so that a list never reads the object store: when an
// upload says it was played, which queue it belongs in and each player's hardest string. every column is new and
// either nullable or defaulted, so the release still serving during a deploy keeps working; the replay worker's claims
// fill in the matches that are here already, and any that release still stores
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.uploads ADD COLUMN played_at timestamptz;

ALTER TABLE replays.matches
  ADD COLUMN list_queue varchar(5) CHECK (list_queue IN ('1v1', '2v2', 'ffa', 'other')),
  -- the line its players' best strings were worked out from; any other than timeline_key means they are still to be
  ADD COLUMN best_string_timeline_key varchar(200),
  ADD COLUMN best_string_tried_at timestamptz;

-- null until it is worked out, and json's own null for a player who landed no string
ALTER TABLE replays.match_players ADD COLUMN best_string jsonb;

CREATE INDEX replays_matches_list_queue_idx ON replays.matches (list_queue, parsed_at DESC, id DESC)
  WHERE merged_into IS NULL;

INSERT INTO replays.maintenance (name, last_run_at)
VALUES ('match-lists', 'epoch'), ('longest-waiting-art', clock_timestamp());
`

export const addListFields = {
  identity: 'replays/0011',
  predecessor: 'replays/0010',
  checksum: '62d9bc0da51dfef0029b9ff32ad7b410ff02db6a1f6b95cf8c0d870484a7532e',
  requires: [],
  sql,
} as const

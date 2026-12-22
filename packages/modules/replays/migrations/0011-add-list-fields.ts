// what the match lists show and filter on, kept with the match so that a list never reads the object store: when an
// upload says it was played, which queue it belongs in and each player's hardest string. every column is new and
// either nullable or defaulted, so the release still serving during a deploy keeps working; the replay worker's claims
// fill in the matches that are here already, and any that release still stores
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.uploads ADD COLUMN played_at timestamptz;

ALTER TABLE replays.matches
  ADD COLUMN list_queue varchar(5) CHECK (list_queue IN ('1v1', '2v2', 'ffa', 'other')),
  ADD COLUMN best_string_tries smallint NOT NULL DEFAULT 0;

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
  checksum: 'a1af516765ae86a9dd93611f756e42d9d5ea8215d93c9d85b341079a585bec07',
  requires: [],
  sql,
} as const

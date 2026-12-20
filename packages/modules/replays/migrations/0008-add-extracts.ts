// extracts: a replay parsed for a replay-api client that no BrawlTome player owns, so it never becomes a match. a new
// table and the kind check widened to the new job kind, so the release still serving during a deploy keeps working:
// it never queues an extract job
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.jobs
  DROP CONSTRAINT jobs_kind_check,
  ADD CONSTRAINT jobs_kind_check CHECK (kind IN ('parse', 'extract', 'reparse'));

-- a replay-api client polls a file's state, which its newest job says until the line is stored
CREATE INDEX replays_jobs_digest_idx ON replays.jobs (digest, created_at);

-- one row per file a replay-api client asked for that isn't a match; pending until its job stores the line
CREATE TABLE replays.extracts (
  digest varchar(71) PRIMARY KEY REFERENCES replays.replay_files(digest),
  -- the last time a client asked; the extract is kept for 7 days after
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  build varchar(64),
  patch varchar(16),
  line_key varchar(200),
  is_reliable boolean,
  completed_at timestamptz,
  CHECK (num_nulls(build, patch, line_key, is_reliable, completed_at) IN (0, 5))
);
`

export const addExtracts = {
  identity: 'replays/0008',
  predecessor: 'replays/0007',
  checksum: '44257d2a685c99b575c603142df391e29564186c7d8493ead00073e576fa8167',
  requires: [],
  sql,
} as const

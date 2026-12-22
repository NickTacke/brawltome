// work a public replay-api key asked for runs after everyone else's. new columns with a default, so the release still
// serving during a deploy keeps working. the index answers how much of that art was asked for today
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.jobs ADD COLUMN is_low_priority boolean NOT NULL DEFAULT false;
ALTER TABLE replays.art_jobs ADD COLUMN is_low_priority boolean NOT NULL DEFAULT false;
CREATE INDEX art_jobs_low_priority_created_at_idx ON replays.art_jobs (created_at) WHERE is_low_priority;
`

export const addLowPriority = {
  identity: 'replays/0011',
  predecessor: 'replays/0010',
  checksum: '988c79cba67df9415790663dfe49fdc915ae8277f1a93d4fe19e7e0738621992',
  requires: [],
  sql,
} as const

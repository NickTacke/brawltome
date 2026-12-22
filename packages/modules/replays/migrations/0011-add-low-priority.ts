// work a public replay-api key asked for runs after everyone else's, unless somebody else asks for it too. is_public
// keeps who asked first, and its index answers how much public art was asked for today. new columns with a default, so
// the release still serving during a deploy keeps working
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.jobs ADD COLUMN is_low_priority boolean NOT NULL DEFAULT false;
ALTER TABLE replays.art_jobs ADD COLUMN is_low_priority boolean NOT NULL DEFAULT false;
ALTER TABLE replays.art_jobs ADD COLUMN is_public boolean NOT NULL DEFAULT false;
CREATE INDEX art_jobs_public_created_at_idx ON replays.art_jobs (created_at) WHERE is_public;
`

export const addLowPriority = {
  identity: 'replays/0011',
  predecessor: 'replays/0010',
  checksum: '45c4b22182ff585fbf87719276f0ad13227bffb992ab14a571e650d402157c4d',
  requires: [],
  sql,
} as const

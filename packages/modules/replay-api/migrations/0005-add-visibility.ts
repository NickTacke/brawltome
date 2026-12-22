// whether BrawlTome may show the match of a file. the ones sent before were all sent to be shown, and so is every one the
// release still serving during a deploy records. the index finds whether anybody sent a file to be shown
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replay_api.parses
  ADD COLUMN visibility varchar(7) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private'));
CREATE INDEX parses_public_digest_idx ON replay_api.parses (digest) WHERE visibility = 'public';
`

export const addVisibility = {
  identity: 'replay-api/0005',
  predecessor: 'replay-api/0004',
  checksum: '4bdf4829880c1cd3a8dc3558e36990228a31009f3fda30a2b8f569ff75997b38',
  requires: [],
  sql,
} as const

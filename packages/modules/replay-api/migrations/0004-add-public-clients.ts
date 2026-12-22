// a public client is one nobody invited: all of them share one daily limit, and the invited sites go first
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replay_api.clients ADD COLUMN is_public boolean NOT NULL DEFAULT false;
CREATE INDEX parses_requested_at_idx ON replay_api.parses (requested_at);
`

export const addPublicClients = {
  identity: 'replay-api/0004',
  predecessor: 'replay-api/0003',
  checksum: 'b5b0c883b7b1b3468ecfd786371766ea44662c577116a2f449f2f6c85717e3a4',
  requires: [],
  sql,
} as const

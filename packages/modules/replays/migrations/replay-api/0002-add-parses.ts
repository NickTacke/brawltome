const sql = `-- one row per file a client sent; a file sent again is the same parse. its state lives in replays, by digest
CREATE TABLE replay_api.parses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES replay_api.clients(id),
  digest varchar(71) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- when the client last sent the file, for its daily limit and pending cap
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (client_id, digest)
);

CREATE INDEX replay_api_parses_client_requested_idx ON replay_api.parses (client_id, requested_at);
`

export const addParses = {
  identity: 'replay-api/0002',
  predecessor: 'replay-api/0001',
  checksum: 'ee24f81fc4495b10d874a1b817a35dc8493a05913460536949026090812d477b',
  requires: [],
  sql,
} as const

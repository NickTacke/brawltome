const sql = `CREATE SCHEMA replay_api;

-- the sites invited to the replay api, one row per key; a revoked key keeps its row
CREATE TABLE replay_api.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(64) NOT NULL,
  -- sha256 of the key as hex; the key itself is never stored
  key_hash char(64) NOT NULL UNIQUE,
  key_prefix varchar(8) NOT NULL,
  status varchar(8) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  daily_parse_limit integer NOT NULL CHECK (daily_parse_limit > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- one live key per site; a site gets a new key once its old one is revoked
CREATE UNIQUE INDEX replay_api_clients_one_active_per_name_idx ON replay_api.clients (name) WHERE status = 'active';
`

export const createReplayApi = {
  identity: 'replay-api/0001',
  predecessor: null,
  checksum: '40112a6db707b49a902a2725a7adf73c1fd7da7b53d2fc397fbbc277837a82b3',
  requires: [],
  sql,
} as const

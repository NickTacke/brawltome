// the foreign key locks accounts.users for a moment
const sql = `SET LOCAL lock_timeout = '5s';

CREATE SCHEMA api_keys;

-- who uses the api: an account, or a site we invited
CREATE TABLE api_keys.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid UNIQUE REFERENCES accounts.users(id) ON DELETE CASCADE,
  site_name varchar(64) UNIQUE,
  request_limit_per_window integer NOT NULL CHECK (request_limit_per_window > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (num_nonnulls(account_id, site_name) = 1)
);

CREATE TABLE api_keys.keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES api_keys.clients(id) ON DELETE CASCADE,
  name varchar(64) NOT NULL,
  -- sha256 of the key as hex; the key itself is never stored
  key_hash char(64) NOT NULL UNIQUE,
  key_prefix varchar(8) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

CREATE INDEX keys_client_idx ON api_keys.keys (client_id);
`

export const createApiKeys = {
  identity: 'api-keys/0001',
  predecessor: null,
  checksum: '737549616c3007687242259ea90bb8a3315fc6eb32f5346a8afc1919f2d3f61b',
  requires: ['accounts/0001'],
  sql,
} as const

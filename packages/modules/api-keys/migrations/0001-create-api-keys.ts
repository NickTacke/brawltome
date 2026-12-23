const sql = `CREATE SCHEMA api_keys;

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
  checksum: 'fc25c57d1b965ce2bc221a3fc8781b68188b1d0d09d969036e54e50fd9683cfd',
  requires: ['accounts/0001'],
  sql,
} as const

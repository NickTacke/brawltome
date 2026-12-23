// the keys move to the api-keys module, so other parts of the api can take them too. a site becomes one client with all
// the keys it had, under the id its parses have, and only its replay limits stay here. the old table stays until a later
// release drops it: the release still serving during the deploy reads its keys there
const sql = `SET LOCAL lock_timeout = '5s';

INSERT INTO api_keys.clients (id, site_name, request_limit_per_window, created_at)
SELECT DISTINCT ON (name) id, name, request_limit_per_window, created_at
FROM replay_api.clients
ORDER BY name, (status = 'active') DESC, created_at DESC, id;

INSERT INTO api_keys.keys (client_id, name, key_hash, key_prefix, created_at, revoked_at)
SELECT client.id, old.name, old.key_hash, old.key_prefix, old.created_at,
  CASE WHEN old.status = 'revoked' THEN clock_timestamp() END
FROM replay_api.clients AS old
JOIN api_keys.clients AS client ON client.site_name = old.name;

CREATE TABLE replay_api.client_limits (
  client_id uuid PRIMARY KEY REFERENCES api_keys.clients(id) ON DELETE CASCADE,
  daily_parse_limit integer NOT NULL CHECK (daily_parse_limit > 0),
  is_public boolean NOT NULL
);

INSERT INTO replay_api.client_limits (client_id, daily_parse_limit, is_public)
SELECT old.id, old.daily_parse_limit, old.is_public
FROM replay_api.clients AS old
JOIN api_keys.clients AS client ON client.id = old.id;

ALTER TABLE replay_api.parses
  DROP CONSTRAINT parses_client_id_fkey,
  ADD CONSTRAINT parses_client_id_fkey FOREIGN KEY (client_id) REFERENCES api_keys.clients(id) ON DELETE CASCADE;
`

export const moveKeys = {
  identity: 'replay-api/0007',
  predecessor: 'replay-api/0006',
  checksum: '78321b4b954b783a7133cd879ad2015f48bcde9dcc090b04e8cacccde3c4c69d',
  requires: ['api-keys/0001'],
  sql,
} as const

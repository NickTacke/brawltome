// a key's own request budget, so a busy site can get more than the 100 a window every key used to share. the window
// itself stays one repo-wide length: request-admission prunes every actor's windows against a single window
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replay_api.clients
  ADD COLUMN request_limit_per_window integer NOT NULL DEFAULT 100 CHECK (request_limit_per_window > 0);
`

export const addClientRequestLimits = {
  identity: 'replay-api/0003',
  predecessor: 'replay-api/0002',
  checksum: '61a8d8ed3711fd18b69051ac3e2117387cb65e9e0ea6a3c964d31e851ea2d63b',
  requires: [],
  sql,
} as const

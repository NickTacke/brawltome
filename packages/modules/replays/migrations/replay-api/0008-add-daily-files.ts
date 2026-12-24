// the days before start from the parses, where a file sent on two days only counts on the later one. files the release
// still serving takes during the deploy aren't counted, and no account has a key yet
const sql = `CREATE TABLE replay_api.daily_files (
  client_id uuid NOT NULL REFERENCES api_keys.clients(id) ON DELETE CASCADE,
  day date NOT NULL,
  files integer NOT NULL CHECK (files > 0),
  PRIMARY KEY (client_id, day)
);

INSERT INTO replay_api.daily_files (client_id, day, files)
SELECT client_id, (requested_at AT TIME ZONE 'UTC')::date, count(*)
FROM replay_api.parses
WHERE (requested_at AT TIME ZONE 'UTC')::date > (statement_timestamp() AT TIME ZONE 'UTC')::date - 30
GROUP BY 1, 2;
`

export const addDailyFiles = {
  identity: 'replay-api/0008',
  predecessor: 'replay-api/0007',
  checksum: '90022bb2c3701a0064ff8d1aedb13abee9ad106d79163a877cdedc14b2c2d5c1',
  requires: ['api-keys/0001'],
  sql,
} as const

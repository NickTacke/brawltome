// what the public api's clients sent was in a schema of its own, from when that was another module. the old keys go for
// good: api-keys has had them since replay-api/0007. the release still serving during the deploy, and the one a rollback
// starts, use the old names, so a view stands at each until a later release drops them with the schema
const sql = `SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM replay_api.clients AS old
    WHERE NOT EXISTS (SELECT 1 FROM api_keys.keys AS key WHERE key.key_hash = old.key_hash)
  ) THEN
    RAISE EXCEPTION 'replay_api.clients has a key that api_keys.keys does not';
  END IF;
END
$$;

DROP TABLE replay_api.clients;

-- an upload reads its client's parses before it touches the other two, so in this order they can't wait for each other
LOCK TABLE replay_api.parses, replay_api.daily_files, replay_api.client_limits IN ACCESS EXCLUSIVE MODE;

ALTER TABLE replay_api.parses RENAME TO client_parses;
ALTER TABLE replay_api.client_parses SET SCHEMA replays;
ALTER TABLE replay_api.daily_files RENAME TO client_daily_files;
ALTER TABLE replay_api.client_daily_files SET SCHEMA replays;
ALTER TABLE replay_api.client_limits SET SCHEMA replays;

CREATE VIEW replay_api.parses AS SELECT * FROM replays.client_parses;
CREATE VIEW replay_api.daily_files AS SELECT * FROM replays.client_daily_files;
CREATE VIEW replay_api.client_limits AS SELECT * FROM replays.client_limits;
`

export const moveClientTables = {
  identity: 'replays/0017',
  predecessor: 'replays/0016',
  checksum: '0555334e47783924b099067eb93e3880a419ba46c6b6ac5ccd1a7655da91904e',
  requires: ['replay-api/0008', 'api-keys/0001'],
  sql,
} as const

// which matches a new bh-native build reads again, set by an operator before the worker reports the build. a build
// without a row reads every match again. a new table, so the release still serving during a deploy keeps working
const sql = `CREATE TABLE replays.build_rereads (
  build varchar(64) PRIMARY KEY,
  scope varchar(16) NOT NULL CHECK (scope IN ('all', 'incomplete', 'none')),
  registered_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
`

export const addBuildRereads = {
  identity: 'replays/0020',
  predecessor: 'replays/0019',
  checksum: '72a77148ec799a09fcfe1fd64fad930f72b981df917e31b2cc1d3a44bb09ae5a',
  requires: [],
  sql,
} as const

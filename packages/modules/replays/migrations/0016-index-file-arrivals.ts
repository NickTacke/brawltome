// the lists look for the files that came in around the same time as a match's (`match-arrivals.ts`)
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX replays_replay_files_created_idx ON replays.replay_files (created_at);
`

export const indexFileArrivals = {
  identity: 'replays/0016',
  predecessor: 'replays/0015',
  checksum: 'a65fa4f15a3dca8986743445f78e3920d7001026482b8bb741e1e2e1d7aa1d8d',
  requires: [],
  sql,
} as const

// a file every site that sent it wants kept off BrawlTome's pages. it is on the file and not on the match, so it is there
// before the match is, and no parse or cleanup writes over it
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.replay_files ADD COLUMN is_private boolean NOT NULL DEFAULT false;
`

export const addIsPrivate = {
  identity: 'replays/0015',
  predecessor: 'replays/0014',
  checksum: '1c0bfc1d8aa0b94030dfe8f14f8839a642a05815ec63b12da9a30e7dd4f0d5cb',
  requires: [],
  sql,
} as const

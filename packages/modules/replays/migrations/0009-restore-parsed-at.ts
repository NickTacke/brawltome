// a reparse used to move parsed_at to the time of the reparse, so every match read again for a new build showed as just
// read. a match's first store sets both times within a microsecond of each other, so created_at is its first read
const sql = `SET LOCAL lock_timeout = '5s';

UPDATE replays.matches SET parsed_at = created_at WHERE parsed_at > created_at + interval '1 second';
`

export const restoreParsedAt = {
  identity: 'replays/0009',
  predecessor: 'replays/0008',
  checksum: '3fd516b90acb00b05b06faf7b1a848398f1a466816d54902c571739aaecc6a1a',
  requires: [],
  sql,
} as const

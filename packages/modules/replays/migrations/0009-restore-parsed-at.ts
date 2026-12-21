// a re-read used to move parsed_at to the time of the re-read, so every match re-read for a new build showed as just
// read. a match is stored once with both times, so created_at is when it was first read
const sql = `SET LOCAL lock_timeout = '5s';

UPDATE replays.matches SET parsed_at = created_at WHERE parsed_at <> created_at;
`

export const restoreParsedAt = {
  identity: 'replays/0009',
  predecessor: 'replays/0008',
  checksum: '15cf2035d9b45a2d62bef5c1ae8350ea1aef2fcdd3e4511f3bad40a7ed4bbfc4',
  requires: [],
  sql,
} as const

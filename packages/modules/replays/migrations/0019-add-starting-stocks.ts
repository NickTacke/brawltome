// the stocks each player started with, which a custom room can set per player, so the match's own number doesn't tell who
// won. nullable, so the release still serving during a deploy keeps working; a match read before this has none until it
// is read again
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.match_players ADD COLUMN starting_stocks integer;
`

export const addStartingStocks = {
  identity: 'replays/0019',
  predecessor: 'replays/0018',
  checksum: '7263eb83489aff828273c58607c6e4399b9f3fdb1a97eb133401ebf793170161',
  requires: [],
  sql,
} as const

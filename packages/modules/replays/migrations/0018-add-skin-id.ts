// which skin each player wore, by the game's id, so a player's picture can be the crossover they played. nullable, so the
// release still serving during a deploy keeps working; a match read before this has none until it is read again
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.match_players ADD COLUMN skin_id integer;
`

export const addSkinId = {
  identity: 'replays/0018',
  predecessor: 'replays/0017',
  checksum: '74385998196e0a29f0d501f04ee5779ec1c748c836b5262e8768f13e089e6c68',
  requires: [],
  sql,
} as const

// a patch's set index is handed out with its match jobs only once an operator switches it on, one patch at a time, and
// they go back to drawing their players themselves once it is switched off. a new column with a default, so the
// release still serving during a deploy keeps working
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE replays.set_indexes ADD COLUMN is_used boolean NOT NULL DEFAULT false;
`

export const addSetSwitch = {
  identity: 'replays/0010',
  predecessor: 'replays/0009',
  checksum: '495f5f8886927f5cea7dd10aae50e8595ab7f63e35bce20842ca513d42340ec5',
  requires: [],
  sql,
} as const

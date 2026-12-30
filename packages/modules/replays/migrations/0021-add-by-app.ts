// uploads the windows app sent by itself, apart from those a player picked on the site. it has a default, so the release
// still serving during a deploy keeps working
const sql = `ALTER TABLE replays.uploads ADD COLUMN by_app boolean NOT NULL DEFAULT false;
`

export const addByApp = {
  identity: 'replays/0021',
  predecessor: 'replays/0020',
  checksum: '7aa09a975d61a4086f3adda3fd20627e664034b138edac083745b0cb62ed8012',
  requires: [],
  sql,
} as const

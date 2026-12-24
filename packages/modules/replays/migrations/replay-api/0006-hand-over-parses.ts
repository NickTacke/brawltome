// a site whose key was replaced sent its older files with a key that is revoked now, and could not hide those. they go to
// its live key, or to the last one it had, as every new key takes them over from here on. where two of its keys sent one
// file only the parse in use stays: a revoked key can't read the other
const sql = `SET LOCAL lock_timeout = '5s';

LOCK TABLE replay_api.parses IN SHARE ROW EXCLUSIVE MODE;

DELETE FROM replay_api.parses AS parse
USING (
  SELECT sent.id, row_number() OVER (
    PARTITION BY client.name, sent.digest ORDER BY (client.status = 'active') DESC, sent.requested_at DESC, sent.id
  ) AS place
  FROM replay_api.parses AS sent
  JOIN replay_api.clients AS client ON client.id = sent.client_id
) AS ranked
WHERE ranked.id = parse.id AND ranked.place > 1;

UPDATE replay_api.parses AS parse SET client_id = holder.id
FROM replay_api.clients AS sender
JOIN (
  SELECT DISTINCT ON (name) id, name FROM replay_api.clients
  ORDER BY name, (status = 'active') DESC, created_at DESC, id
) AS holder ON holder.name = sender.name
WHERE sender.id = parse.client_id AND holder.id <> sender.id;
`

export const handOverParses = {
  identity: 'replay-api/0006',
  predecessor: 'replay-api/0005',
  checksum: 'd26d04dc24bbc75cd5aee8e450dcce8be7f2dc90840ff7f715b9dddea183fd27',
  requires: [],
  sql,
} as const

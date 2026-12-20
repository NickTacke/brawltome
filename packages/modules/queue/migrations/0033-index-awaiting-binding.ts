// the statistics planner lists the operations awaiting binding on every pass, and there are almost never any; without
// this index, finding none read the whole table. building it blocks writes to the table for one scan of it
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS refresh_operations_awaiting_binding
  ON queue.operations (kind, created_at, id)
  WHERE status = 'awaiting_binding';`

export const indexAwaitingBinding = {
  identity: 'refresh-operations/0033',
  predecessor: 'refresh-operations/0032',
  checksum: 'c4329b267481c4ffc77d442246ef4f7ad3ed148e80da93a7850343549f271cd4',
  sql,
} as const

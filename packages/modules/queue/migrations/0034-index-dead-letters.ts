// the dead-letter gauge counts dead letters every few seconds, and without this index it read the whole table to find
// the 1% that are. the key also orders the dead-letter list. building it blocks writes to the table for one scan of it,
// 0.16 s on a production-sized copy
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS refresh_operations_dead_letters
  ON queue.operations (completed_at DESC, id DESC)
  WHERE status = 'dead_letter';`

export const indexDeadLetters = {
  identity: 'refresh-operations/0034',
  predecessor: 'refresh-operations/0033',
  checksum: '31f2874a23db7820ca1277db337ddd7336e69baed6586821ab0dfd6e06fff219',
  sql,
} as const

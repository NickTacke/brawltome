// deleting a queue operation checks every key that points at it, and these two keys had no index, so each check read
// the whole table. the builds block writes to collection_attempts and statistics_collection_seals for 0.08 s on a
// cold production-sized copy
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS collection_attempts_effect_operation
  ON statistics.collection_attempts (effect_operation_id);

CREATE INDEX IF NOT EXISTS statistics_collection_seals_publication_operation
  ON statistics.statistics_collection_seals (publication_operation_id);`

export const indexOperationKeys = {
  identity: 'statistics/0008',
  predecessor: 'statistics/0007',
  checksum: '87bc0bec4b09649316ac1b17132573fab99245fab1e058dfc923433ad9a71e12',
  sql,
} as const

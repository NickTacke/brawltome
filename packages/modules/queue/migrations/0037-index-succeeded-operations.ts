// the retention pruner deletes each kind's oldest succeeded operations
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS refresh_operations_succeeded_by_kind
  ON queue.operations (kind, completed_at)
  WHERE status = 'succeeded';`

export const indexSucceededOperations = {
  identity: 'refresh-operations/0037',
  predecessor: 'refresh-operations/0036',
  checksum: '6672607413dd2df590a2ddb8ca7b0b711334746ba8e6ada5047b4ceeec3d2ebb',
  sql,
} as const

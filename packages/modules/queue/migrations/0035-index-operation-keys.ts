// deleting an operation or a schedule occurrence checks every key that points at it, and these three keys had no
// index, so each check read the whole referencing table. readEffectLineage reads by effect_operation_id too. almost no
// update of an operation is HOT, so autovacuum starts at 2% dead rows instead of 20%. the builds block writes to
// operations and schedule_occurrences for 0.9 s on a cold production-sized copy
const sql = `SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS refresh_operations_effect_operation
  ON queue.operations (effect_operation_id);

CREATE INDEX IF NOT EXISTS refresh_operations_origin_schedule_occurrence
  ON queue.operations (origin_schedule_occurrence_id)
  WHERE origin_schedule_occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS refresh_operations_occurrence_deduplicated_to
  ON queue.schedule_occurrences (deduplicated_to_operation_id)
  WHERE deduplicated_to_operation_id IS NOT NULL;

ALTER TABLE queue.operations SET (autovacuum_vacuum_scale_factor = 0.02);`

export const indexOperationKeys = {
  identity: 'refresh-operations/0035',
  predecessor: 'refresh-operations/0034',
  checksum: 'dc4000b2719a684be9ab22cd8c7ba8756c0cbe1d8fb6e8ab31284ffbff1a4078',
  sql,
} as const

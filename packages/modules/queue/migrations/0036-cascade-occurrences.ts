// an occurrence only records how its operation came to be, so it goes when the operation is deleted. a replay keeps
// its original's occurrence, but it also points at the original through effect_operation_id, so the original can't be
// deleted while a replay exists
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE queue.schedule_occurrences
  DROP CONSTRAINT schedule_occurrences_operation_id_fkey,
  ADD CONSTRAINT schedule_occurrences_operation_id_fkey
    FOREIGN KEY (operation_id) REFERENCES queue.operations (id) ON DELETE CASCADE,
  DROP CONSTRAINT schedule_occurrences_deduplicated_to_operation_id_fkey,
  ADD CONSTRAINT schedule_occurrences_deduplicated_to_operation_id_fkey
    FOREIGN KEY (deduplicated_to_operation_id) REFERENCES queue.operations (id) ON DELETE CASCADE;`

export const cascadeOccurrences = {
  identity: 'refresh-operations/0036',
  predecessor: 'refresh-operations/0035',
  checksum: 'b71abb30b968ada7bb2285818afbd0435fd2d7f200c6dc4b42ce06866001cf6e',
  sql,
} as const

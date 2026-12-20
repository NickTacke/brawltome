// an effect marks that its operation's write landed, so it goes when the operation is deleted
const sql = `SET LOCAL lock_timeout = '5s';

ALTER TABLE rankings.leaderboard_effects
  DROP CONSTRAINT leaderboard_effects_operation_id_fkey,
  ADD CONSTRAINT leaderboard_effects_operation_id_fkey
    FOREIGN KEY (operation_id) REFERENCES queue.operations (id) ON DELETE CASCADE;`

export const cascadeLeaderboardEffects = {
  identity: 'rankings/0016',
  predecessor: 'rankings/0015',
  // the queue schema got its name in refresh-operations/0032
  requires: ['refresh-operations/0032'],
  checksum: '7b527aa9ac9be85e73d21f4cf05c9af91ea39ac1f2b6bbc765efd25feef76100',
  sql,
} as const

import type { Sql } from '@brawltome/foundation'

// the newest match is drawn first, so somebody who just sent one never waits for a long queue of redraws. while newer
// ones keep coming that alone would pass an older one by for good, so every ten minutes a claim starts at the other end.
// a warm or predraw job goes before any match, so the turn is kept until none can be claimed
export async function isLongestWaitingTurn(sql: Sql, now: Date): Promise<boolean> {
  const turn = await sql`
    UPDATE replays.maintenance SET last_run_at = ${now}
    WHERE name = 'longest-waiting-art' AND last_run_at <= ${now}::timestamptz - interval '10 minutes'
      AND NOT EXISTS (
        SELECT 1 FROM replays.art_jobs
        WHERE kind <> 'match' AND status = 'pending' AND (wait_until IS NULL OR wait_until <= clock_timestamp())
      )
  `

  return turn.count === 1
}

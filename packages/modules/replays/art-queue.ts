import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ReplaysDeps } from './model'

// art jobs wait here until the worker claims them. a match, or a patch for each kind of patch job, has at most one
// waiting or running job, so queueing again while one is active does nothing; the active job reads the match's line
// when it is claimed. a match whose line has no timeline is never queued: there is nothing to draw, so its art stays
// none

/** Queues an art export for a stored match and marks its art queued. */
export async function queueArtJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, matchId: string): Promise<void> {
  if (!deps.artStore) return

  await queueMatchArt(deps.database.sql, matchId)
}

/**
 * Queues the drawing of a patch's pre-drawn sets, after its warm job and ahead of its matches. Nothing queues one on
 * its own: an operator does, once the sets are to be used.
 */
export async function queuePredrawJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, patch: string): Promise<void> {
  if (!deps.artStore) return

  await deps.database.sql`
    INSERT INTO replays.art_jobs (kind, patch) VALUES ('predraw', ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

/** Queues the export of a patch's maps and default looks, ahead of its matches. */
export async function queueWarmJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, patch: string): Promise<void> {
  if (!deps.artStore) return

  await queueWarmArt(deps.database.sql, patch)
}

/** Queues a stored match's art export; false when one is active already or the match has nothing to draw. */
export async function queueMatchArt(sql: Sql | TransactionSql, matchId: string): Promise<boolean> {
  const queued = await sql`
    WITH queued AS (
      INSERT INTO replays.art_jobs (kind, match_id, patch)
      SELECT 'match', id, patch FROM replays.matches WHERE id = ${matchId} AND has_timeline
      ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
      RETURNING match_id
    )
    UPDATE replays.matches SET art_state = 'queued', art_failure = NULL WHERE id IN (SELECT match_id FROM queued)
  `

  return queued.count === 1
}

export async function queueWarmArt(sql: Sql, patch: string): Promise<void> {
  await sql`
    INSERT INTO replays.art_jobs (kind, patch) VALUES ('warm', ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

/** Queues a patch's warm job unless it ever had one, whatever became of it. */
export async function queueFirstWarmArt(sql: Sql, patch: string): Promise<void> {
  await sql`
    INSERT INTO replays.art_jobs (kind, patch)
    SELECT 'warm', ${patch}
    WHERE NOT EXISTS (SELECT 1 FROM replays.art_jobs WHERE kind = 'warm' AND patch = ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

/** Queues an art export for every match with a line whose art was drawn in another format, or never. */
export async function queueArtForFormat(transaction: TransactionSql, format: number): Promise<void> {
  // the matches first, in id order: a re-parse locks its match before it queues art, so taking the job rows first
  // could leave each waiting on the other. a match nobody uploaded or opened is drawn when it is first opened instead
  await transaction`
    SELECT id FROM replays.matches AS match
    WHERE art_format IS DISTINCT FROM ${format} AND timeline_key IS NOT NULL AND has_timeline AND merged_into IS NULL
      AND ${isWaitedOn(transaction)}
    ORDER BY id
    FOR UPDATE
  `

  await transaction`
    WITH queued AS (
      INSERT INTO replays.art_jobs (kind, match_id, patch)
      SELECT 'match', id, patch FROM replays.matches AS match
      WHERE art_format IS DISTINCT FROM ${format} AND timeline_key IS NOT NULL AND has_timeline AND merged_into IS NULL
        AND ${isWaitedOn(transaction)}
      ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
      RETURNING match_id
    )
    UPDATE replays.matches SET art_state = 'queued', art_failure = NULL WHERE id IN (SELECT match_id FROM queued)
  `
}

function isWaitedOn(sql: TransactionSql) {
  return sql`(match.art_state <> 'none' OR EXISTS (SELECT 1 FROM replays.match_uploads WHERE match_id = match.id))`
}

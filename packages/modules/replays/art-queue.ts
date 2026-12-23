import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { ReplaysDeps } from './model'

// art jobs wait here until the worker claims them. a match, or a patch for each kind of patch job, has at most one
// waiting or running job, so queueing again while one is active does nothing; the active job reads the match's line
// when it is claimed. a match whose line has no timeline is never queued: there is nothing to draw, so its art stays
// none

export async function queueArtJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, matchId: string): Promise<void> {
  if (!deps.artStore) {
    return
  }

  await queueMatchArt(deps.database.sql, matchId)
}

// after its warm job and ahead of its matches. a new patch gets its first one by itself (queueFirstPatchArt); an
// operator queues any later one
export async function queuePredrawJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, patch: string): Promise<void> {
  if (!deps.artStore) {
    return
  }

  await deps.database.sql`
    INSERT INTO replays.art_jobs (kind, patch) VALUES ('predraw', ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

export async function queueWarmJob(deps: Pick<ReplaysDeps, 'database' | 'artStore'>, patch: string): Promise<void> {
  if (!deps.artStore) {
    return
  }

  await queueWarmArt(deps.database.sql, patch)
}

// false when an export is active already or the match has nothing to draw. the match is locked before its job is
// written, the order a re-parse takes them in, so neither waits on the other
export async function queueMatchArt(
  sql: Sql | TransactionSql,
  matchId: string,
  { isPublic }: { isPublic: boolean } = { isPublic: false },
): Promise<boolean> {
  const queued = await sql`
    WITH queued AS (
      INSERT INTO replays.art_jobs (kind, match_id, patch, is_low_priority, is_public)
      SELECT 'match', id, patch, ${isPublic}::boolean, ${isPublic}::boolean FROM replays.matches
      WHERE id = ${matchId} AND has_timeline AND timeline_key IS NOT NULL
      FOR UPDATE
      ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
      RETURNING match_id
    )
    UPDATE replays.matches SET art_state = 'queued', art_failure = NULL WHERE id IN (SELECT match_id FROM queued)
  `

  return queued.count === 1
}

// for a match somebody uploaded: queues art nobody asked for yet, and moves up art that waits with low priority. a
// merged match is left alone, since the match it became holds the art
export async function queueUploadedArt(
  deps: Pick<ReplaysDeps, 'database' | 'artStore'>,
  matchId: string,
): Promise<void> {
  const [match] = await deps.database.sql<Array<{ artState: string }>>`
    SELECT art_state AS "artState" FROM replays.matches WHERE id = ${matchId} AND merged_into IS NULL
  `

  if (match?.artState === 'none') {
    await queueArtJob(deps, matchId)
  }

  // also after queueing, which does nothing when a public key asked for the art since the read
  if (match) {
    await raiseWaitingArt(deps.database.sql, matchId)
  }
}

// art a public replay-api key asks for goes last, and only so much of it is queued a day. the lock keeps requests at
// the same moment from passing the total together
export async function queuePublicArt(
  sql: Sql,
  matchId: string,
  dailyTotal: number,
): Promise<'queued' | 'asked-before' | 'total-used-up'> {
  // most requests once the total is used up end here, without waiting for the lock
  if ((await countPublicArtToday(sql)) >= dailyTotal) {
    return 'total-used-up'
  }

  return sql.begin(async (transaction) => {
    await transaction`SET LOCAL lock_timeout = '5s'`
    await transaction`SELECT pg_advisory_xact_lock(hashtextextended('replays-public-art', 0))`

    const [match] = await transaction<Array<{ artState: string }>>`
      SELECT art_state AS "artState" FROM replays.matches WHERE id = ${matchId}
    `

    if (match?.artState !== 'none') {
      return 'asked-before'
    }

    if ((await countPublicArtToday(transaction)) >= dailyTotal) {
      return 'total-used-up'
    }

    return (await queueMatchArt(transaction, matchId, { isPublic: true })) ? 'queued' : 'asked-before'
  })
}

// art waiting with low priority moves up once somebody who isn't asks for it, also when it waits again because its
// worker died. it still counts as public art
export async function raiseWaitingArt(sql: Sql | TransactionSql, matchId: string): Promise<void> {
  await sql`
    UPDATE replays.art_jobs SET is_low_priority = false
    WHERE kind = 'match' AND match_id = ${matchId} AND is_low_priority
      AND (status = 'pending' OR (status = 'processing' AND lease_expires_at <= clock_timestamp()))
  `
}

// since midnight UTC
async function countPublicArtToday(sql: Sql | TransactionSql): Promise<number> {
  const [row] = await sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM replays.art_jobs
    WHERE is_public AND created_at >= date_trunc('day', statement_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
  `

  return row?.count ?? 0
}

export async function queueWarmArt(sql: Sql, patch: string): Promise<void> {
  await sql`
    INSERT INTO replays.art_jobs (kind, patch) VALUES ('warm', ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

// unless the patch ever had one of the kind, whatever became of it
export async function queueFirstPatchArt(sql: Sql, kind: 'warm' | 'predraw', patch: string): Promise<void> {
  await sql`
    INSERT INTO replays.art_jobs (kind, patch)
    SELECT ${kind}, ${patch}
    WHERE NOT EXISTS (SELECT 1 FROM replays.art_jobs WHERE kind = ${kind} AND patch = ${patch})
    ON CONFLICT (kind, (coalesce(match_id::text, patch))) WHERE status IN ('pending', 'processing') DO NOTHING
  `
}

// every match with a line whose art was drawn in another format, or never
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

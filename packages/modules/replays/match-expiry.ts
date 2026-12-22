import type { Database, Sql, TransactionSql } from '@brawltome/foundation'
import { deleteUnlessInUse } from './art-complete'
import { queueLine } from './extracts'
import { findInsights, logInsightsFailure } from './insights'
import type { Priority } from './job-priority'
import { deleteLineAndCopies } from './line-copies'
import type { StoredMatchRow } from './match-row'
import { findMatchRow } from './match-row'
import type { ReplaysDeps } from './model'
import { LostLineError } from './stored-json'

// a match nobody uploaded keeps its line, and what was made from it, for as long as somebody opens it. after that its
// result, stats, best strings and insights stay, and whoever opens it again has its file played again, while that file
// is still stored. an uploaded match keeps everything

export const DAYS_KEPT_AFTER_READ = 30
export const DAYS_KEPT_AFTER_WATCH = 90

// 36,000 a day, more than the replay worker can parse
const MATCHES_PER_RUN = 25

type Opened = 'read' | 'watched'

// read: only its data went out. watched: somebody plays it back. written at most once a day per match, and left to the
// next read while a parse or a drawing holds the match, so no read waits on one. it comes before reading the match's
// line, or the cleanup could still take that away
export async function noteOpened(sql: Sql, digest: string, opened: Opened): Promise<void> {
  const days = opened === 'watched' ? DAYS_KEPT_AFTER_WATCH : DAYS_KEPT_AFTER_READ

  await sql`
    UPDATE replays.matches SET kept_until = clock_timestamp() + ${days} * interval '1 day'
    WHERE id IN (
      SELECT id FROM replays.matches
      WHERE digest = ${digest} AND kept_until < clock_timestamp() + ${days - 1} * interval '1 day'
      FOR UPDATE SKIP LOCKED
    )
  `

  // one still due was held, maybe by the cleanup taking its line away, so this waits to see which came first
  await sql`
    UPDATE replays.matches SET kept_until = clock_timestamp() + ${days} * interval '1 day'
    WHERE digest = ${digest} AND timeline_key IS NOT NULL AND kept_until <= clock_timestamp()
  `
}

// for a match BrawlTome uses on its own pages, so its data stays however long nobody opens it. like a read, it never waits for a
// parse or a drawing that holds the match
export async function keepMatch(database: Database, digest: string): Promise<void> {
  await database.sql`
    UPDATE replays.matches SET kept_until = 'infinity'
    WHERE id IN (
      SELECT id FROM replays.matches WHERE digest = ${digest} AND kept_until < 'infinity' FOR UPDATE SKIP LOCKED
    )
  `
}

// the match somebody is about to play back, as it is once the cleanup can't take its line away any more
export async function openMatch(sql: Sql, id: string): Promise<StoredMatchRow | null> {
  const match = await findMatchRow(sql, id)

  if (!match) {
    return null
  }

  await noteOpened(sql, match.digest, 'watched')

  return findMatchRow(sql, match.id)
}

// not awaited by the claim that starts it, since the worker gives up on a slow answer
export function startMatchExpiry(deps: ReplaysDeps): void {
  expireMatchesIfDue(deps, new Date()).catch((error: unknown) => {
    deps.logger.error('replays.match_expiry.failed', error)
  })
}

// at most once a minute
export async function expireMatchesIfDue(deps: ReplaysDeps, now: Date): Promise<void> {
  const due = await deps.database.sql`
    UPDATE replays.maintenance SET last_run_at = ${now}
    WHERE name = 'match-expiry' AND last_run_at <= ${now}::timestamptz - interval '1 minute'
  `

  if (due.count === 1) {
    await expireMatches(deps)
  }
}

// returns how many matches gave up their line
export async function expireMatches(deps: ReplaysDeps): Promise<number> {
  const { sql } = deps.database

  const candidates = await sql<Candidate[]>`
    SELECT match.id, match.digest, match.build, match.patch, match.map_id AS "mapId",
      match.timeline_key AS "timelineKey"
    FROM replays.matches AS match
    WHERE ${isExpired(sql)} ORDER BY match.kept_until LIMIT ${MATCHES_PER_RUN}
  `

  let expired = 0

  for (const candidate of candidates) {
    const kept = await tryFindInsights(deps, candidate)
    const dropped = kept ? await dropLine(sql, candidate, kept.insightsKey) : null

    if (dropped) {
      await tryDeleteFiles(deps, dropped)
      expired += 1
    }
  }

  return expired
}

type Candidate = Pick<StoredMatchRow, 'id' | 'digest' | 'build' | 'patch' | 'mapId'> & { timelineKey: string }

// the insights are all that will be left of the line, so a match whose can't be read or worked out keeps its line
// another day, and doesn't hold up the matches after it. with the line itself lost there is nothing to wait for, and
// whoever opens the match has its file played again
async function tryFindInsights(deps: ReplaysDeps, match: Candidate): Promise<{ insightsKey: string | null } | null> {
  try {
    const { key } = await findInsights(deps, match)

    return { insightsKey: key }
  } catch (error) {
    logInsightsFailure(deps.logger, match.id, error)

    if (error instanceof LostLineError) {
      return { insightsKey: null }
    }

    await deps.database.sql`
      UPDATE replays.matches SET kept_until = clock_timestamp() + interval '1 day'
      WHERE id = ${match.id} AND kept_until <= clock_timestamp()
    `

    return null
  }
}

type DroppedMatch = {
  id: string
  digest: string
  build: string
  timelineKey: string
  manifestKey: string | null
}

// the row goes first, so a visitor arriving meanwhile has the file played again instead of finding a line that is gone.
// the file and then the match are locked, the order a parse takes them in, and the match is read again under the
// lock. one parsed meanwhile isn't due any more, so the insights are of the line that goes
async function dropLine(sql: Sql, { id, digest }: Candidate, insightsKey: string | null): Promise<DroppedMatch | null> {
  return sql.begin(async (transaction) => {
    await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${digest} FOR UPDATE`
    await transaction`SELECT 1 FROM replays.matches WHERE id = ${id} FOR UPDATE`

    const [match] = await transaction<DroppedMatch[]>`
      SELECT match.id, match.digest, match.build, match.timeline_key AS "timelineKey",
        match.art_manifest_key AS "manifestKey"
      FROM replays.matches AS match WHERE match.id = ${id} AND ${isExpired(transaction)}
    `

    if (!match) {
      return null
    }

    await transaction`
      UPDATE replays.matches SET timeline_key = NULL, insights_key = ${insightsKey}, art_state = 'none',
        art_manifest_key = NULL, art_format = NULL, art_failure = NULL
      WHERE id = ${id}
    `

    return match
  })
}

// one that is being parsed or drawn waits for a later run. a merged match and the one it became stay as they are
function isExpired(sql: Sql | TransactionSql) {
  return sql`
    match.timeline_key IS NOT NULL AND match.kept_until <= clock_timestamp() AND match.merged_into IS NULL
    AND NOT EXISTS (SELECT 1 FROM replays.matches AS merged WHERE merged.merged_into = match.id)
    AND NOT EXISTS (SELECT 1 FROM replays.match_uploads WHERE match_id = match.id)
    AND NOT EXISTS (SELECT 1 FROM replays.uploads WHERE digest = match.digest AND status = 'queued')
    AND NOT EXISTS (
      SELECT 1 FROM replays.jobs WHERE digest = match.digest AND status IN ('pending', 'processing'))
    AND NOT EXISTS (
      SELECT 1 FROM replays.art_jobs WHERE match_id = match.id AND status IN ('pending', 'processing'))
  `
}

// nothing names the files once the row let go of them, so what a failed store leaves behind is logged by its keys
async function tryDeleteFiles(deps: ReplaysDeps, match: DroppedMatch): Promise<void> {
  try {
    await deleteFiles(deps, match)
  } catch (error) {
    const { id, digest, build, timelineKey, manifestKey } = match

    deps.logger.error('replays.match_expiry.files_left', error, {
      matchId: id,
      digest,
      build,
      timelineKey,
      manifestKey,
    })
  }
}

// art shared with other matches stays
async function deleteFiles(deps: ReplaysDeps, match: DroppedMatch): Promise<void> {
  const { id: matchId, digest, build, timelineKey } = match

  await deleteLineAndCopies(deps.objectStore, { digest, build, lineKey: timelineKey, matchId })

  if (match.manifestKey && deps.artStore) {
    await deleteUnlessInUse({ sql: deps.database.sql, artStore: deps.artStore }, match.manifestKey)
  }
}

// has the file of a match that gave up its line played again. false when the line is there, when the file is gone with
// its patch, or when this was tried in the last days already
export async function reviveMatch(
  transaction: TransactionSql,
  digest: string,
  priority: Priority = { isLowPriority: false },
): Promise<boolean> {
  const [file] = await transaction`
    SELECT 1 FROM replays.replay_files WHERE digest = ${digest} AND deleted_at IS NULL FOR UPDATE
  `

  const [match] = await transaction`
    SELECT 1 FROM replays.matches WHERE digest = ${digest} AND timeline_key IS NULL
      AND NOT EXISTS (SELECT 1 FROM replays.extracts WHERE digest = ${digest})
  `

  if (!file || !match) {
    return false
  }

  await queueLine(transaction, digest, priority)

  return true
}

import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { Fragment } from 'postgres'

// incomplete: a match without a timeline, or one that failed a check
export const REREAD_SCOPES = ['all', 'incomplete', 'none'] as const

export type RereadScope = (typeof REREAD_SCOPES)[number]

export class BuildAlreadySeenError extends Error {}

// a build's re-parses are queued once, when the worker first reports it, so this has to come before
export async function registerBuildReread(sql: Sql, build: string, scope: RereadScope): Promise<void> {
  await sql.begin(async (transaction) => {
    // waits out a first report of this build that is queueing its matches right now, and holds back a later one
    await transaction`LOCK TABLE replays.builds IN SHARE MODE`

    const [seen] = await transaction`SELECT 1 FROM replays.builds WHERE build = ${build}`

    if (seen) {
      throw new BuildAlreadySeenError(`the worker reported ${build} before, so what it reads again is settled`)
    }

    await transaction`
      INSERT INTO replays.build_rereads (build, scope) VALUES (${build}, ${scope})
      ON CONFLICT (build) DO UPDATE SET scope = excluded.scope, registered_at = clock_timestamp()
    `
  })
}

// patch by patch, as the worker loads a game anew for each change of old patch, and jobs go in the order they came
export async function queueReparses(transaction: TransactionSql, build: string): Promise<void> {
  const scope = await rereadScopeOf(transaction, build)

  await insertReparses(transaction, build, scope)
}

export type ReparsesBehind = { build: string; count: number }

// every match the newest build didn't read, those its registered scope skipped too. null before the worker reported a
// build. a dry run only counts them
export async function queueReparsesBehind(
  sql: Sql,
  { isDryRun }: { isDryRun: boolean },
): Promise<ReparsesBehind | null> {
  const build = await newestBuild(sql)

  if (build === null) {
    return null
  }

  const count = isDryRun ? await countReparses(sql, build, 'all') : await insertReparses(sql, build, 'all')

  return { build, count }
}

async function insertReparses(sql: Sql | TransactionSql, build: string, scope: RereadScope): Promise<number> {
  const queued = await sql`
    INSERT INTO replays.jobs (digest, kind)
    SELECT digest, 'reparse' FROM (${reparseCandidates(sql, build, scope)}) AS candidate
    ORDER BY patch, digest
    ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
  `

  return queued.count
}

async function countReparses(sql: Sql, build: string, scope: RereadScope): Promise<number> {
  const [counted] = await sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM (${reparseCandidates(sql, build, scope)}) AS candidate
  `

  return counted?.count ?? 0
}

// a match whose file and line are kept, that the build didn't read and that no job waits for
function reparseCandidates(sql: Sql | TransactionSql, build: string, scope: RereadScope): Fragment {
  return sql`
    SELECT match.digest, file.patch
    FROM replays.matches AS match
    JOIN replays.replay_files AS file ON file.digest = match.digest
    WHERE file.deleted_at IS NULL AND match.build <> ${build} AND match.timeline_key IS NOT NULL
      AND (${scope} = 'all' OR (${scope} = 'incomplete' AND NOT (match.has_timeline AND match.is_reliable)))
      AND NOT EXISTS (
        SELECT 1 FROM replays.jobs AS job WHERE job.digest = match.digest AND job.status IN ('pending', 'processing'))
  `
}

// null before the worker reported any
export async function newestBuild(sql: Sql): Promise<string | null> {
  const [newest] = await sql<Array<{ build: string }>>`
    SELECT build FROM replays.builds ORDER BY first_seen_at DESC LIMIT 1
  `

  return newest?.build ?? null
}

async function rereadScopeOf(transaction: TransactionSql, build: string): Promise<RereadScope> {
  const [registered] = await transaction<Array<{ scope: RereadScope }>>`
    SELECT scope FROM replays.build_rereads WHERE build = ${build}
  `

  return registered?.scope ?? 'all'
}

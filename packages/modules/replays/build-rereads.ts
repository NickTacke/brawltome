import type { Sql, TransactionSql } from '@brawltome/foundation'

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

  await transaction`
    INSERT INTO replays.jobs (digest, kind)
    SELECT match.digest, 'reparse'
    FROM replays.matches AS match
    JOIN replays.replay_files AS file ON file.digest = match.digest
    WHERE file.deleted_at IS NULL AND match.build <> ${build} AND match.timeline_key IS NOT NULL
      AND (${scope} = 'all' OR (${scope} = 'incomplete' AND NOT (match.has_timeline AND match.is_reliable)))
    ORDER BY file.patch, file.digest
    ON CONFLICT (digest) WHERE status IN ('pending', 'processing') DO NOTHING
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

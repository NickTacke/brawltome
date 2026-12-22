import type { Sql } from '@brawltome/foundation'
import { workOutBestStrings } from './best-strings'
import { logInsightsFailure } from './insights'
import { MAX_ATTEMPTS } from './limits'
import { noteListQueues } from './list-queue'
import type { ReplaysDeps } from './model'

// fills in what the match lists need for matches stored without it: those from before the lists had it, those an
// older release stored during a deploy, and those whose insights failed right after the parse

// a match's line takes a moment to read, and the claim that starts this waits for it
const STRINGS_PER_RUN = 5

// at most once a minute; claims call this
export async function fillMatchListsIfDue(deps: ReplaysDeps, now: Date): Promise<void> {
  const due = await deps.database.sql`
    UPDATE replays.maintenance SET last_run_at = ${now}
    WHERE name = 'match-lists' AND last_run_at <= ${now}::timestamptz - interval '1 minute'
  `

  if (due.count === 1) {
    await fillMatchLists(deps)
  }
}

export async function fillMatchLists(deps: ReplaysDeps): Promise<void> {
  await fillListQueues(deps.database.sql)

  for (const matchId of await takeMatchesWithoutStrings(deps.database.sql)) {
    await workOutBestStrings(deps, matchId).catch((error: unknown) => logInsightsFailure(deps.logger, matchId, error))
  }
}

async function fillListQueues(sql: Sql): Promise<void> {
  const unsorted = await sql<Array<{ id: string }>>`SELECT id FROM replays.matches WHERE list_queue IS NULL`

  if (unsorted.length === 0) {
    return
  }

  await noteListQueues(
    sql,
    unsorted.map((match) => match.id),
  )
}

// a try counts before it is made, so a match that can't be read is given up after MAX_ATTEMPTS, and the ones tried
// least go first, so it doesn't hold the others back meanwhile. a new parse starts the count again
async function takeMatchesWithoutStrings(sql: Sql): Promise<string[]> {
  const taken = await sql<Array<{ id: string }>>`
    UPDATE replays.matches SET best_string_tries = best_string_tries + 1
    WHERE id IN (
      SELECT match.id FROM replays.matches AS match
      WHERE match.merged_into IS NULL AND match.best_string_tries < ${MAX_ATTEMPTS}
        AND EXISTS (SELECT 1 FROM replays.match_players WHERE match_id = match.id AND best_string IS NULL)
      ORDER BY match.best_string_tries, match.parsed_at DESC, match.id
      LIMIT ${STRINGS_PER_RUN}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id
  `

  return taken.map((match) => match.id)
}

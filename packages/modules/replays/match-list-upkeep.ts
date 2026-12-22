import type { Sql } from '@brawltome/foundation'
import { tryBestStrings } from './best-strings'
import { noteListQueues } from './list-queue'
import type { ReplaysDeps } from './model'

// fills in what the match lists need for matches stored without it: those from before the lists had it, those an
// older release stored during a deploy, and those whose insights failed right after the parse

// even when every try runs into its timeout, a run is over before the next one is due
const STRINGS_PER_RUN = 5

// not awaited by the claim that starts it: the worker gives up on a slow answer, and the job it was given stays leased
export function startMatchListUpkeep(deps: ReplaysDeps): void {
  fillMatchListsIfDue(deps, new Date()).catch((error: unknown) => {
    deps.logger.error('replays.match_lists.failed', error)
  })
}

// at most once a minute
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
    await tryBestStrings(deps, matchId)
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

// never tried first, then the longest ago, so a match that can't be read doesn't hold the others back. it is tried
// again every hour: the store may have been away, or a later release may read it. a new parse is tried right away
async function takeMatchesWithoutStrings(sql: Sql): Promise<string[]> {
  const taken = await sql<Array<{ id: string }>>`
    UPDATE replays.matches SET best_string_tried_at = clock_timestamp()
    WHERE id IN (
      SELECT id FROM replays.matches
      WHERE merged_into IS NULL AND timeline_key IS NOT NULL AND best_string_timeline_key IS DISTINCT FROM timeline_key
        AND (best_string_tried_at IS NULL OR best_string_tried_at <= clock_timestamp() - interval '1 hour')
      ORDER BY best_string_tried_at NULLS FIRST, parsed_at DESC, id
      LIMIT ${STRINGS_PER_RUN}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id
  `

  return taken.map((match) => match.id)
}

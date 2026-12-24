import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { Fragment } from 'postgres'
import type { PatchPeriod } from './patch-releases'
import { periodOf, readPatchReleases } from './patch-releases'

// when a match was played, and the time the lists sort it by. both are worked out from its uploads and its patch's
// period every time, so they can be settled again whenever either changes

// few enough that an upload never waits long for its match
const batchSize = 1000

// the caller holds the match's lock
export async function settleMatchTime(transaction: TransactionSql, matchId: string): Promise<void> {
  const [match] = await transaction<Array<{ patch: string }>>`SELECT patch FROM replays.matches WHERE id = ${matchId}`

  if (!match) {
    return
  }

  await settleTimes(transaction, [matchId], periodOf(match.patch, await readPatchReleases(transaction)))
}

type SentAgain = { matchId: string; uploadId: string; playedAt: Date }

// an upload keeps one time, so one that can't be right must not take the place of one that can. the caller holds the
// match's lock
export async function noteTimeSentAgain(
  transaction: TransactionSql,
  { matchId, uploadId, playedAt }: SentAgain,
): Promise<void> {
  const [match] = await transaction<Array<{ patch: string; parsedAt: Date }>>`
    SELECT patch, parsed_at AS "parsedAt" FROM replays.matches WHERE id = ${matchId}
  `

  if (!match) {
    return
  }

  const { from, until } = periodOf(match.patch, await readPatchReleases(transaction))
  const isPossible = (at: Date) => (!from || at >= from) && (!until || at <= until) && at <= match.parsedAt

  if (!isPossible(playedAt)) {
    return
  }

  await transaction`
    UPDATE replays.uploads SET played_at = ${playedAt}
    WHERE id = ${uploadId} AND (played_at IS NULL OR played_at > ${playedAt} OR played_at < ${from ?? playedAt})
  `

  await settleMatchTime(transaction, matchId)
}

export async function settleAllMatchTimes(sql: Sql): Promise<void> {
  const releases = await readPatchReleases(sql)
  const patches = await sql<Array<{ patch: string }>>`SELECT DISTINCT patch FROM replays.matches`

  for (const { patch } of patches) {
    const period = periodOf(patch, releases)
    const matchIds = await listUnsettled(sql, patch, period)

    for (let start = 0; start < matchIds.length; start += batchSize) {
      await settleBatch(sql, matchIds.slice(start, start + batchSize), period)
    }
  }
}

// locked by id, in the order the art queue locks them too, so neither waits for the other. the times are worked out once
// the locks are held, as an upload may have brought an earlier one until then
async function settleBatch(sql: Sql, matchIds: string[], period: PatchPeriod): Promise<void> {
  await sql.begin(async (transaction) => {
    await transaction`SELECT 1 FROM replays.matches WHERE id = ANY(${matchIds}::uuid[]) ORDER BY id FOR UPDATE`
    await settleTimes(transaction, matchIds, period)
  })
}

async function listUnsettled(sql: Sql, patch: string, period: PatchPeriod): Promise<string[]> {
  const unsettled = await sql<Array<{ id: string }>>`
    SELECT match.id
    FROM replays.matches AS match
    JOIN (${timesWhere(sql, sql`patch = ${patch}`, period)}) AS timed ON timed.id = match.id
    WHERE (match.played_at, match.listed_at) IS DISTINCT FROM (timed.played_at, timed.listed_at)
    ORDER BY match.id
  `

  return unsettled.map((match) => match.id)
}

async function settleTimes(transaction: TransactionSql, matchIds: string[], period: PatchPeriod): Promise<void> {
  await transaction`
    UPDATE replays.matches AS match
    SET played_at = timed.played_at, listed_at = timed.listed_at
    FROM (${timesWhere(transaction, transaction`id = ANY(${matchIds}::uuid[])`, period)}) AS timed
    WHERE match.id = timed.id
      AND (match.played_at, match.listed_at) IS DISTINCT FROM (timed.played_at, timed.listed_at)
  `
}

// when the replay api was sent the file of `match`, for a match nothing else tells the time of. most sites send a replay
// as its match ends, but an upload by hand comes whenever, so a match somebody uploaded has none, and neither has one
// that came in after its patch had ended. counted for the same reason as in `isHidden`
export function arrivalOf(sql: Sql): Fragment {
  return sql`(
    SELECT file.created_at FROM replays.replay_files AS file
    WHERE file.digest = match.digest AND file.created_at <= match.listed_at AND match.played_at IS NULL
      AND (SELECT count(*) FROM replays.match_uploads WHERE match_id = match.id) = 0
  )`
}

// the earliest time its uploads say counts, as a copied file only ever has a later one. a time outside the period of
// its patch, or after the match was read, is a copy or a wrong clock. without one that counts the match is as old as it
// can be sure to be: read already, and before the next patch
function timesWhere(sql: Sql | TransactionSql, isChosen: Fragment, { from, until }: PatchPeriod): Fragment {
  return sql`
    SELECT bounded.id, min(upload.played_at) AS played_at, coalesce(min(upload.played_at), bounded.latest) AS listed_at
    FROM (
      SELECT id, least(parsed_at, ${until}::timestamptz) AS latest FROM replays.matches WHERE ${isChosen}
    ) AS bounded
    LEFT JOIN replays.match_uploads AS link ON link.match_id = bounded.id
    LEFT JOIN replays.uploads AS upload ON upload.id = link.upload_id
      AND upload.played_at BETWEEN coalesce(${from}::timestamptz, '-infinity') AND bounded.latest
    GROUP BY bounded.id, bounded.latest
  `
}

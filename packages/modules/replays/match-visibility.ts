import type { Sql, TransactionSql } from '@brawltome/foundation'

// a match nobody uploaded on BrawlTome is hidden while the sites that sent its file all want it private, and a custom room
// whatever they want. every page and list leaves it out, as if it weren't stored; only the replay api still reads it, by
// its file

// for a query that names replays.matches `match`. as EXISTS, postgres reads every file and upload into memory for each
// page of a list; a subquery for one value looks up only the rows of the page
export function isHidden(sql: Sql | TransactionSql) {
  return sql`(
    (match.is_custom OR (SELECT is_private FROM replays.replay_files WHERE digest = match.digest))
    AND (SELECT count(*) FROM replays.match_uploads WHERE match_id = match.id) = 0
  )`
}

// held until the transaction ends, so of two requests deciding about one file the later sees what the earlier did
export async function lockReplayFile(transaction: TransactionSql, digest: string): Promise<void> {
  await transaction`SELECT 1 FROM replays.replay_files WHERE digest = ${digest} FOR UPDATE`
}

// under the file's lock, or the answer may be old by the time it is used
export async function isFilePrivate(transaction: TransactionSql, digest: string): Promise<boolean> {
  const [file] = await transaction<Array<{ isPrivate: boolean }>>`
    SELECT is_private AS "isPrivate" FROM replays.replay_files WHERE digest = ${digest}
  `

  return file?.isPrivate ?? false
}

export async function setFilePrivacy(transaction: TransactionSql, digest: string, isPrivate: boolean): Promise<void> {
  await transaction`
    UPDATE replays.replay_files SET is_private = ${isPrivate} WHERE digest = ${digest} AND is_private <> ${isPrivate}
  `
}

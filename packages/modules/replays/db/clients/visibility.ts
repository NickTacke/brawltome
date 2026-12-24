import type { ApiClient } from '@brawltome/api-keys'
import { lockApiClient } from '@brawltome/api-keys'
import type { ReplayVisibility } from '@brawltome/contracts'
import type { Database, TransactionSql } from '@brawltome/foundation'
import { lockReplayFile, setFilePrivacy } from '../../match-visibility'
import type { Parse } from './parses'

// each client says for its own parse whether BrawlTome may show the match. a file several clients sent is private only
// while they all want it so: one that made it public can't have it hidden by another

// after the client's parse is written, in the same transaction
export async function settleFilePrivacy(transaction: TransactionSql, digest: string): Promise<void> {
  // the parses are read under the file's lock, so of two clients at once the later one sees the other's
  await lockReplayFile(transaction, digest)

  const [published] = await transaction`
    SELECT 1 FROM replays.client_parses WHERE digest = ${digest} AND visibility = 'public' LIMIT 1
  `

  await setFilePrivacy(transaction, digest, published === undefined)
}

// null when the client has no parse with this id. nothing is parsed or counted for it, so a site can go through all it
// ever sent
export async function setParseVisibility(
  database: Database,
  client: ApiClient,
  parseId: string,
  visibility: ReplayVisibility,
): Promise<Parse | null> {
  return database.sql.begin(async (transaction) => {
    await lockApiClient(transaction, client)

    const [parse] = await transaction<Parse[]>`
      UPDATE replays.client_parses SET visibility = ${visibility} WHERE id = ${parseId} AND client_id = ${client.id}
      RETURNING id, digest, visibility
    `

    if (!parse) {
      return null
    }

    await settleFilePrivacy(transaction, parse.digest)

    return parse
  })
}

import type { PlayerRankedProfileContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { createPostgresCareerPlayers } from '../db/career/postgres-career-players'
import { createPostgresRankedPlayers } from '../db/ranked/postgres-ranked-players'
import { mapPlayerRankedProfile } from './map-ranked-profile'

export async function readPlayerRankedProfile(
  database: Database,
  brawlhallaId: number,
): Promise<PlayerRankedProfileContract | null> {
  const career = createPostgresCareerPlayers(database)

  const ranked = createPostgresRankedPlayers(database, {
    resolveCareerMainLegend: (id) => career.mainLegendById(id),
  })

  return mapPlayerRankedProfile(await ranked.byId(brawlhallaId))
}

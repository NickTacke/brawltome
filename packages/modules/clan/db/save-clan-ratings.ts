import type { Database } from '@brawltome/foundation'
import type { ClanRatings } from '../domain/clan-ratings'
import { excluded } from './excluded'
import { ratings } from './tables'

type RatedClan = ClanRatings & { clanId: number }

export async function saveClanRatings(database: Database, ratedAt: Date, ratedClans: RatedClan[]): Promise<void> {
  if (ratedClans.length === 0) {
    return
  }

  await database.db
    .insert(ratings)
    .values(ratedClans.map((clan) => ({ ...clan, ratedAt })))
    .onConflictDoUpdate({
      target: ratings.clanId,
      set: {
        ratedAt: excluded(ratings.ratedAt),
        ratedMembers: excluded(ratings.ratedMembers),
        averageRating: excluded(ratings.averageRating),
        valhallan: excluded(ratings.valhallan),
        diamond: excluded(ratings.diamond),
        platinum: excluded(ratings.platinum),
        gold: excluded(ratings.gold),
        silverOrLower: excluded(ratings.silverOrLower),
        topPlayerId: excluded(ratings.topPlayerId),
        topRating: excluded(ratings.topRating),
        topLegend: excluded(ratings.topLegend),
      },
    })
}

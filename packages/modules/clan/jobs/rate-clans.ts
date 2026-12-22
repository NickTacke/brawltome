import type { Database } from '@brawltome/foundation'
import { listClansToRate } from '../db/list-clans-to-rate'
import { saveClanRatings } from '../db/save-clan-ratings'
import type { MemberRating } from '../domain/clan-ratings'
import { rateClan } from '../domain/clan-ratings'

// every stored clan about once an hour and a half, at a run every five minutes
export const clansRatedPerRun = 400

export type RateClansDependencies = {
  database: Database
  // the ratings of those players who are on this season's ladder
  readMemberRatings: (playerIds: number[]) => Promise<MemberRating[]>
  now: () => Date
}

// reads our own data only, so it goes on when V1 is down. returns how many clans it rated
export async function rateClans({ database, readMemberRatings, now }: RateClansDependencies): Promise<number> {
  const ratedAt = now()
  const rosters = await listClansToRate(database, clansRatedPerRun)
  const memberRatings = await readMemberRatings(rosters.flatMap(({ memberIds }) => memberIds))
  const ratingsByPlayer = new Map(memberRatings.map((rating) => [rating.brawlhallaId, rating]))

  const ratedClans = rosters.map(({ clanId, memberIds }) => {
    const ratings = memberIds.flatMap((memberId) => ratingsByPlayer.get(memberId) ?? [])

    return { clanId, ...rateClan(ratings) }
  })

  await saveClanRatings(database, ratedAt, ratedClans)

  return ratedClans.length
}

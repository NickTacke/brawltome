export type MemberRating = {
  brawlhallaId: number
  rating: number
  // 'Diamond' or 'Gold 3', null when the source sent none
  tier: string | null
  // the name key
  mainLegend: string | null
}

export type ClanRatings = {
  ratedMembers: number
  averageRating: number | null
  valhallan: number
  diamond: number
  platinum: number
  gold: number
  silverOrLower: number
  topPlayerId: number | null
  topRating: number | null
  topLegend: string | null
}

type RankCounts = Pick<ClanRatings, 'valhallan' | 'diamond' | 'platinum' | 'gold' | 'silverOrLower'>

const rankByTierName: ReadonlyMap<string, keyof RankCounts> = new Map([
  ['Valhallan', 'valhallan'],
  ['Diamond', 'diamond'],
  ['Platinum', 'platinum'],
  ['Gold', 'gold'],
])

function countRanks(ratings: MemberRating[]): RankCounts {
  const counts: RankCounts = { valhallan: 0, diamond: 0, platinum: 0, gold: 0, silverOrLower: 0 }

  for (const { tier } of ratings) {
    const [tierName = ''] = (tier ?? '').split(' ')

    counts[rankByTierName.get(tierName) ?? 'silverOrLower'] += 1
  }

  return counts
}

function averageOf(ratings: MemberRating[]): number | null {
  const sum = ratings.reduce((total, { rating }) => total + rating, 0)

  return ratings.length === 0 ? null : Math.round(sum / ratings.length)
}

// what a clan's members who played ranked this season add up to
export function rateClan(ratings: MemberRating[]): ClanRatings {
  // the lower id wins a tie, so the top player doesn't change between two runs
  const [topPlayer] = ratings.toSorted((a, b) => b.rating - a.rating || a.brawlhallaId - b.brawlhallaId)

  return {
    ratedMembers: ratings.length,
    averageRating: averageOf(ratings),
    ...countRanks(ratings),
    topPlayerId: topPlayer?.brawlhallaId ?? null,
    topRating: topPlayer?.rating ?? null,
    topLegend: topPlayer?.mainLegend ?? null,
  }
}

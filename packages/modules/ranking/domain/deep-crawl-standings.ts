import type { SourceLeaderboardPage } from './leaderboard-source'
import { resolveTier } from './resolve-tier'

export type LeaderboardDeepCrawlName = { brawlhallaId: number; name: string }

export type LeaderboardDeepCrawlStanding = LeaderboardDeepCrawlName & {
  region: string
  rating: number
  peakRating: number
  tier: string
  wins: number
  games: number
}

// the deep crawl feeds Players directly instead of publishing a generation, with the tier resolved as publication
// does
export function leaderboardDeepCrawlStandings(page: SourceLeaderboardPage): LeaderboardDeepCrawlStanding[] {
  return page.rankings.flatMap((row) => {
    if (row.identity.type !== 'one-vs-one-player' && row.identity.type !== 'solo-two-vs-two-player') {
      return []
    }

    return [
      {
        brawlhallaId: row.identity.player.id,
        name: row.identity.player.username,
        region: row.region,
        rating: row.rating,
        peakRating: row.best_rating,
        tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
        wins: row.wins,
        games: row.wins + row.losses,
      },
    ]
  })
}

export type LeaderboardDeepCrawlTeam = Omit<LeaderboardDeepCrawlStanding, 'brawlhallaId' | 'name'> & {
  brawlhallaIdOne: number
  brawlhallaIdTwo: number
}

// fixed 2v2 rows carry the usernames from when the team formed, so these only name players we have no name for
export function leaderboardDeepCrawlTeamNames(page: SourceLeaderboardPage): LeaderboardDeepCrawlName[] {
  return page.rankings.flatMap(({ identity }) =>
    identity.type === 'fixed-two-vs-two-team'
      ? identity.players.map(({ id, username }) => ({ brawlhallaId: id, name: username }))
      : [],
  )
}

export function leaderboardDeepCrawlTeams(page: SourceLeaderboardPage): LeaderboardDeepCrawlTeam[] {
  return page.rankings.flatMap((row) => {
    if (row.identity.type !== 'fixed-two-vs-two-team') {
      return []
    }

    const [one, two] = row.identity.players

    return [
      {
        brawlhallaIdOne: one.id,
        brawlhallaIdTwo: two.id,
        region: row.region,
        rating: row.rating,
        peakRating: row.best_rating,
        tier: resolveTier({ apiTier: row.tier, bestRating: row.best_rating }).tier,
        wins: row.wins,
        games: row.wins + row.losses,
      },
    ]
  })
}

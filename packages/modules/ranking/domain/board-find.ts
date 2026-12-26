import type { PublishedLeaderboardIdentity } from './leaderboard-publication'
import type { RegionalLeaderboardScope } from './leaderboard-source'

export type FoundRow = {
  standing: number
  region: RegionalLeaderboardScope
  rating: number
  identity: PublishedLeaderboardIdentity
}

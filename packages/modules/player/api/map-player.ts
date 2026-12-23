import type { PlayerContract } from '@brawltome/contracts'
import type { PlayerStandings } from '../db/standings/read-player-standings'
import type { SeasonStanding } from '../domain/player-standing'
import { officialTier } from '../domain/player-standing'
import type { PlayerBoardPlaces } from './runtime'

type StandingContract = NonNullable<PlayerContract['ranked']['soloTwoVsTwo']>
type RankContract = NonNullable<PlayerContract['ranked']['oneVsOne']>['rank']

function mapStanding(standing: SeasonStanding, isListedValhallan: boolean): StandingContract {
  const { season, region, rating, peakRating, tier, wins, games, seenAt } = standing

  return {
    season,
    region,
    rating,
    peakRating,
    tier: officialTier(tier, isListedValhallan),
    wins,
    games,
    seenAt: seenAt.toISOString(),
  }
}

function mapRank({ globalRank, regionRank }: PlayerBoardPlaces): RankContract {
  return globalRank === null && regionRank === null ? null : { region: regionRank, global: globalRank }
}

// the boards are of the season running now, so they say nothing about an older standing
export function mapPlayer(player: PlayerStandings, currentSeason: number, places: PlayerBoardPlaces): PlayerContract {
  const { brawlhallaId, name, otherNames, oneVsOne, twoVsTwo, soloTwoVsTwo } = player
  const { valhallan } = places
  const isCurrent = ({ season }: SeasonStanding) => season === currentSeason

  const valhallanTeammates = new Set(
    valhallan?.fixedTwoVsTwoTeams.flatMap(({ brawlhallaIdOne, brawlhallaIdTwo }) => [brawlhallaIdOne, brawlhallaIdTwo]),
  )

  return {
    brawlhallaId,
    name,
    otherNames,
    ranked: {
      oneVsOne: oneVsOne && {
        ...mapStanding(oneVsOne, isCurrent(oneVsOne) && valhallan?.oneVsOne === true),
        rank: isCurrent(oneVsOne) ? mapRank(places) : null,
      },
      twoVsTwo: twoVsTwo.map(({ partner, ...standing }) => ({
        partner,
        ...mapStanding(standing, isCurrent(standing) && valhallanTeammates.has(partner.brawlhallaId)),
      })),
      soloTwoVsTwo:
        soloTwoVsTwo && mapStanding(soloTwoVsTwo, isCurrent(soloTwoVsTwo) && valhallan?.soloTwoVsTwo === true),
    },
  }
}

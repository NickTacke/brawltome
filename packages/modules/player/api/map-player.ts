import type { PlayerContract } from '@brawltome/contracts'
import { getLegendById } from '@brawltome/game-data/legends'
import { readableLegendName } from '@brawltome/game-data/reference-data'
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

// null too for a legend newer than our game data
export function mapMainLegend(legendId: number | null): PlayerContract['mainLegend'] {
  const legend = legendId === null ? undefined : getLegendById(legendId)

  return legend ? { id: legend.heroId, name: readableLegendName(legend.displayName) } : null
}

// the boards are of the season running now, so they say nothing about an older standing
export function mapPlayer(player: PlayerStandings, currentSeason: number, places: PlayerBoardPlaces): PlayerContract {
  const { brawlhallaId, name, otherNames, mainLegendId, oneVsOne, twoVsTwo, soloTwoVsTwo } = player
  const { valhallan } = places
  const isCurrent = ({ season }: SeasonStanding) => season === currentSeason

  const valhallanTeammates = new Set(
    valhallan?.fixedTwoVsTwoTeams.flatMap(({ brawlhallaIdOne, brawlhallaIdTwo }) => [brawlhallaIdOne, brawlhallaIdTwo]),
  )

  return {
    brawlhallaId,
    name,
    otherNames,
    mainLegend: mapMainLegend(mainLegendId),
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

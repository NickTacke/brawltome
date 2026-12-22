import type { RankedRegion } from '@brawltome/game-data/ranked'
import type { SeasonPicks } from '@brawltome/player'

// with fewer games one legend can be all a player was seen on
export const pickGamesFloor = 10

type ShareSums = { sum: number; squares: number }

// the shares of games every player has on a legend, added up per region. a player without the legend counts as zero
export type PickSample = {
  players: number
  playersByRegion: Map<RankedRegion, number>
  sumsByLegend: Map<number, Map<RankedRegion, ShareSums>>
}

export type ShareEstimate = { share: number; variance: number }

export function gamesOf({ legends }: Pick<SeasonPicks, 'legends'>): number {
  return legends.reduce((total, { games }) => total + games, 0)
}

// a player can come from several sources, and then only the newest counts, also when they have dropped since
export function countedPlayers(ratingFloor: number, ...sources: SeasonPicks[][]): SeasonPicks[] {
  const newestById = new Map<number, SeasonPicks>()

  for (const picks of sources.flat()) {
    const known = newestById.get(picks.brawlhallaId)

    if (!known || known.observedAt < picks.observedAt) {
      newestById.set(picks.brawlhallaId, picks)
    }
  }

  return [...newestById.values()].filter((picks) => picks.rating >= ratingFloor && gamesOf(picks) >= pickGamesFloor)
}

export function samplePicks(players: SeasonPicks[]): PickSample {
  const sample: PickSample = { players: players.length, playersByRegion: new Map(), sumsByLegend: new Map() }

  for (const player of players) {
    const totalGames = gamesOf(player)

    sample.playersByRegion.set(player.region, (sample.playersByRegion.get(player.region) ?? 0) + 1)

    for (const { legendId, games } of player.legends) {
      const share = games / totalGames
      const sumsByRegion = sample.sumsByLegend.get(legendId) ?? new Map<RankedRegion, ShareSums>()
      const { sum, squares } = sumsByRegion.get(player.region) ?? { sum: 0, squares: 0 }

      sumsByRegion.set(player.region, { sum: sum + share, squares: squares + share * share })
      sample.sumsByLegend.set(legendId, sumsByRegion)
    }
  }

  return sample
}

function spreadOf(players: number, { sum, squares }: ShareSums): number {
  return Math.max(squares - (sum * sum) / players, 0) / Math.max(players - 1, 1)
}

function worldwideSums(sample: PickSample, legendId: number): ShareSums {
  const sums = [...(sample.sumsByLegend.get(legendId)?.values() ?? [])]

  return {
    sum: sums.reduce((total, { sum }) => total + sum, 0),
    squares: sums.reduce((total, { squares }) => total + squares, 0),
  }
}

// a region's own spread is never trusted below the worldwide one: a legend nobody plays there would look exact
export function estimateShare(sample: PickSample, legendId: number, region: RankedRegion): ShareEstimate {
  const players = sample.playersByRegion.get(region) ?? 0
  const sums = sample.sumsByLegend.get(legendId)?.get(region) ?? { sum: 0, squares: 0 }
  const spread = Math.max(spreadOf(players, sums), spreadOf(sample.players, worldwideSums(sample, legendId)))

  return { share: sums.sum / players, variance: spread / players }
}

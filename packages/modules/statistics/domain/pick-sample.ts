import type { RankedRegion } from '@brawltome/game-data/ranked'
import type { LadderPlayer, SeasonPicks } from '@brawltome/player'

// where diamond starts. last season's runs hardly reached platinum in the big regions, and platinum players pick other
// legends, so there is nothing to compare theirs with
export const pickRatingFloor = 2000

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

// a player counts for the region they stand in now, wherever they were last seen
export function playersOnLadder(ladder: LadderPlayer[], players: SeasonPicks[]): SeasonPicks[] {
  const regionById = new Map(ladder.map(({ brawlhallaId, region }) => [brawlhallaId, region]))

  return players.flatMap((picks) => {
    const region = regionById.get(picks.brawlhallaId)

    return region ? [{ ...picks, region }] : []
  })
}

export function countByRegion(ladder: LadderPlayer[]): Map<RankedRegion, number> {
  const playersByRegion = new Map<RankedRegion, number>()

  for (const { region } of ladder) {
    playersByRegion.set(region, (playersByRegion.get(region) ?? 0) + 1)
  }

  return playersByRegion
}

type PlayerShares = { region: RankedRegion; shares: Map<number, number> }

export function sharesOf(player: SeasonPicks): Map<number, number> {
  const totalGames = gamesOf(player)

  return new Map(player.legends.map(({ legendId, games }) => [legendId, games / totalGames]))
}

export function sampleShares(players: PlayerShares[]): PickSample {
  const sample: PickSample = { players: players.length, playersByRegion: new Map(), sumsByLegend: new Map() }

  for (const { region, shares } of players) {
    sample.playersByRegion.set(region, (sample.playersByRegion.get(region) ?? 0) + 1)

    for (const [legendId, share] of shares) {
      const sumsByRegion = sample.sumsByLegend.get(legendId) ?? new Map<RankedRegion, ShareSums>()
      const { sum, squares } = sumsByRegion.get(region) ?? { sum: 0, squares: 0 }

      sumsByRegion.set(region, { sum: sum + share, squares: squares + share * share })
      sample.sumsByLegend.set(legendId, sumsByRegion)
    }
  }

  return sample
}

export function samplePicks(players: SeasonPicks[]): PickSample {
  return sampleShares(players.map((player) => ({ region: player.region, shares: sharesOf(player) })))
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

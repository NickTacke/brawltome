import type { SeasonLegendContract, SeasonLegendsContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { legendSlug, normalizeWeaponName } from '@brawltome/game-data'
import { getLegendById } from '@brawltome/game-data/legends'
import { countSeasonPlayers, firstDetectedSeason, readSeasonPicks, readSeasonStarts } from '@brawltome/player'
import { readCollectedPicks } from '../db/collected-picks'
import type { SeasonSamples } from '../domain/legend-shares'
import { legendShares, regionsWithOwnShares } from '../domain/legend-shares'
import type { LegendWins } from '../domain/legend-wins'
import { legendWins } from '../domain/legend-wins'
import { countedPlayers, pickGamesFloor, samplePicks } from '../domain/pick-sample'

type SeasonStart = Awaited<ReturnType<typeof readSeasonStarts>>[number]

// where diamond starts. last season's runs hardly reached platinum in the big regions, and platinum players pick other
// legends, so a change since then could just be who was seen
export const pickRatingFloor = 2000

// early in a season the shares swing on the first players seen
export const pickPlayersFloor = 400

// the player tables only hold a player's newest season, so last season comes from the collector alone
async function readLastSample(database: Database, last: SeasonStart, endsAt: string) {
  if (last.season < firstDetectedSeason) {
    return null
  }

  const collected = await readCollectedPicks(database, { from: last.startsAt, to: endsAt })
  const players = countedPlayers(pickRatingFloor, collected)

  return players.length < pickPlayersFloor ? null : samplePicks(players)
}

async function readCurrentPlayers(database: Database, startsAt: string) {
  const collected = await readCollectedPicks(database, { from: startsAt, to: new Date().toISOString() })
  const knownIds = collected.map(({ brawlhallaId }) => brawlhallaId)
  const refreshed = await readSeasonPicks(database, { startsAt, ratingFloor: pickRatingFloor, knownIds })

  return countedPlayers(pickRatingFloor, refreshed, collected)
}

// null for a legend our game data doesn't know yet, and for its entries that aren't a legend, such as random
function legendOf(samples: SeasonSamples, legendId: number, wins: LegendWins): SeasonLegendContract | null {
  const reference = getLegendById(legendId)

  if (!reference?.weaponOne) {
    return null
  }

  return {
    legendNameKey: legendSlug(legendId, reference.displayName),
    name: reference.displayName,
    weapons: [normalizeWeaponName(reference.weaponOne), normalizeWeaponName(reference.weaponTwo)],
    ...wins,
    picks: legendShares(samples, legendId),
  }
}

// null until a season start has been seen, because before that a game could be from any season
export async function readSeasonLegends(database: Database): Promise<SeasonLegendsContract> {
  const [last, current] = (await readSeasonStarts(database)).slice(-2)

  if (!last || !current || current.season < firstDetectedSeason) {
    return null
  }

  const [players, lastSample, ladderPlayers] = await Promise.all([
    readCurrentPlayers(database, current.startsAt),
    readLastSample(database, last, current.startsAt),
    countSeasonPlayers(database, { startsAt: current.startsAt, ratingFloor: pickRatingFloor }),
  ])

  const samples = { current: samplePicks(players), last: lastSample, ladderPlayers }
  const hasEnoughPlayers = players.length >= pickPlayersFloor && ladderPlayers.size > 0
  const winsByLegend = hasEnoughPlayers ? [...legendWins(players)] : []
  const regions = regionsWithOwnShares(samples)

  return {
    ...current,
    ratingFloor: pickRatingFloor,
    gamesFloor: pickGamesFloor,
    scopes: [
      { scope: 'all', players: players.length },
      ...regions.map((region) => ({ scope: region, players: samples.current.playersByRegion.get(region) ?? 0 })),
    ],
    legends: winsByLegend
      .map(([legendId, wins]) => legendOf(samples, legendId, wins))
      .filter((legend) => legend !== null),
  }
}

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

// where platinum starts. the collector covers platinum and diamond
export const pickRatingFloor = 1680

// early in a season the shares swing on the first players seen
export const pickPlayersFloor = 400

// the player tables only hold a player's newest season, so last season comes from the collector alone
async function readLastSample(database: Database, last: SeasonStart, endsAt: string) {
  if (last.season < firstDetectedSeason) {
    return null
  }

  const picks = await readCollectedPicks(database, { from: last.startsAt, to: endsAt, ratingFloor: pickRatingFloor })
  const players = countedPlayers(picks)

  return players.length < pickPlayersFloor ? null : samplePicks(players)
}

async function readCurrentPlayers(database: Database, startsAt: string) {
  const now = new Date().toISOString()

  const [refreshed, collected] = await Promise.all([
    readSeasonPicks(database, { startsAt, ratingFloor: pickRatingFloor }),
    readCollectedPicks(database, { from: startsAt, to: now, ratingFloor: pickRatingFloor }),
  ])

  return countedPlayers(refreshed, collected)
}

// null for a legend our game data doesn't know yet
function legendOf(samples: SeasonSamples, legendId: number, wins: LegendWins): SeasonLegendContract | null {
  const reference = getLegendById(legendId)

  if (!reference) {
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
  const winsByLegend = players.length < pickPlayersFloor ? [] : [...legendWins(players)]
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

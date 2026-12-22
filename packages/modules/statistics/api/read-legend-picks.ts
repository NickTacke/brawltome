import type { LegendPicksContract, PickedLegendContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { legendSlug, normalizeWeaponName } from '@brawltome/game-data'
import { getLegendById } from '@brawltome/game-data/legends'
import { countSeasonPlayers, firstDetectedSeason, readSeasonPicks, readSeasonStarts } from '@brawltome/player'
import { readCollectedPicks } from '../db/collected-picks'
import type { ChangeSamples } from '../domain/legend-changes'
import { legendChanges, sampleChanges } from '../domain/legend-changes'
import type { SeasonSamples } from '../domain/legend-shares'
import { legendShares, regionsWithOwnShares } from '../domain/legend-shares'
import type { LegendWins } from '../domain/legend-wins'
import { legendWins } from '../domain/legend-wins'
import { countedPlayers, pickGamesFloor, samplePicks } from '../domain/pick-sample'

export type SeasonStart = Awaited<ReturnType<typeof readSeasonStarts>>[number]

// where diamond starts. last season's runs hardly reached platinum in the big regions, and platinum players pick other
// legends, so there is nothing to compare theirs with
export const pickRatingFloor = 2000

// early in a season the shares swing on the first players seen
export const pickPlayersFloor = 400

export async function readCurrentPlayers(database: Database, startsAt: string) {
  const collected = await readCollectedPicks(database, { from: startsAt, to: new Date().toISOString() })
  const knownIds = collected.map(({ brawlhallaId }) => brawlhallaId)
  const refreshed = await readSeasonPicks(database, { startsAt, ratingFloor: pickRatingFloor, knownIds })

  return countedPlayers(pickRatingFloor, refreshed, collected)
}

// the player tables only hold a player's newest season, so last season comes from the collector alone. any rating
// counts, because these are the same players as now
async function readLastPlayers(database: Database, last: SeasonStart, endsAt: string) {
  if (last.season < firstDetectedSeason) {
    return []
  }

  return countedPlayers(0, await readCollectedPicks(database, { from: last.startsAt, to: endsAt }))
}

type Samples = { season: SeasonSamples; changes: ChangeSamples | null }

// null for a legend our game data doesn't know yet, and for its entries that aren't a legend, such as random
function legendOf({ season, changes }: Samples, legendId: number, wins: LegendWins): PickedLegendContract | null {
  const reference = getLegendById(legendId)

  if (!reference?.weaponOne) {
    return null
  }

  return {
    legendNameKey: legendSlug(legendId, reference.displayName),
    weapons: [normalizeWeaponName(reference.weaponOne), normalizeWeaponName(reference.weaponTwo)],
    ...wins,
    picks: legendShares(season, legendId).map(({ scope, share }) => ({ scope, share })),
    changes: changes ? legendChanges(changes, season.ladderPlayers, legendId) : [],
  }
}

function pickScopes(samples: SeasonSamples) {
  const { current, ladderPlayers } = samples
  const everyone = [...ladderPlayers.values()].reduce((total, players) => total + players, 0)

  return [
    { scope: 'all' as const, players: current.players, ladderPlayers: everyone },
    ...regionsWithOwnShares(samples).map((region) => ({
      scope: region,
      players: current.playersByRegion.get(region) ?? 0,
      ladderPlayers: ladderPlayers.get(region) ?? 0,
    })),
  ]
}

function changeScopes({ season, changes }: Samples) {
  if (!changes) {
    return []
  }

  const regions = regionsWithOwnShares({ ...season, current: changes.to })

  return [
    { scope: 'all' as const, players: changes.to.players },
    ...regions.map((region) => ({ scope: region, players: changes.to.playersByRegion.get(region) ?? 0 })),
  ]
}

// null until a season start has been seen, because before that a game could be from any season
export async function readLegendPicks(database: Database): Promise<LegendPicksContract> {
  const [last, current] = (await readSeasonStarts(database)).slice(-2)

  if (!last || !current || current.season < firstDetectedSeason) {
    return null
  }

  const floors = { ratingFloor: pickRatingFloor, gamesFloor: pickGamesFloor }

  const [players, lastPlayers, ladderPlayers] = await Promise.all([
    readCurrentPlayers(database, current.startsAt),
    readLastPlayers(database, last, current.startsAt),
    countSeasonPlayers(database, { startsAt: current.startsAt, ...floors }),
  ])

  const changes = sampleChanges(players, lastPlayers)

  const samples: Samples = {
    season: { current: samplePicks(players), last: null, ladderPlayers },
    changes: changes.to.players >= pickPlayersFloor ? changes : null,
  }

  const hasEnoughPlayers = players.length >= pickPlayersFloor && ladderPlayers.size > 0
  const winsByLegend = hasEnoughPlayers ? [...legendWins(players)] : []

  return {
    ...current,
    ...floors,
    scopes: pickScopes(samples.season),
    changeScopes: changeScopes(samples),
    legends: winsByLegend
      .map(([legendId, wins]) => legendOf(samples, legendId, wins))
      .filter((legend) => legend !== null),
  }
}

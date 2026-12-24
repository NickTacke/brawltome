import type { LegendPicksContract, PickedLegendContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { legendSlug, normalizeWeaponName } from '@brawltome/game-data'
import { getLegendById } from '@brawltome/game-data/legends'
import type { LadderPlayer } from '@brawltome/player'
import { firstDetectedSeason, readLadderPlayers, readSeasonPicks, readSeasonStarts } from '@brawltome/player'
import { readCollectedPicks } from '../db/collected-picks'
import { readStoredPicks } from '../db/season-picks'
import type { ChangeSamples } from '../domain/legend-changes'
import { legendChanges, sampleChanges } from '../domain/legend-changes'
import type { SeasonSamples } from '../domain/legend-shares'
import { legendShares, regionsWithOwnShares } from '../domain/legend-shares'
import type { LegendWins } from '../domain/legend-wins'
import { legendWins } from '../domain/legend-wins'
import {
  countByRegion,
  countedPlayers,
  pickGamesFloor,
  pickRatingFloor,
  playersOnLadder,
  samplePicks,
} from '../domain/pick-sample'

type SeasonStart = Awaited<ReturnType<typeof readSeasonStarts>>[number]

// early in a season the shares swing on the first players seen
const pickPlayersFloor = 400

// picks can be six days old, so the ladder says who is in diamond now, and in which region
async function readCurrentPlayers(database: Database, startsAt: string, ladder: LadderPlayer[]) {
  const playerIds = ladder.map(({ brawlhallaId }) => brawlhallaId)
  const season = { from: startsAt, to: new Date().toISOString(), playerIds }

  const [stored, collected, refreshed] = await Promise.all([
    readStoredPicks(database, season),
    readCollectedPicks(database, season),
    readSeasonPicks(database, { startsAt, playerIds }),
  ])

  return playersOnLadder(ladder, countedPlayers(stored, collected, refreshed))
}

// the player tables only hold a player's newest season, so last season comes from what was collected. any rating counts,
// because these are the same players as now
async function readLastPlayers(database: Database, last: SeasonStart, endsAt: string, ladder: LadderPlayer[]) {
  if (last.season < firstDetectedSeason) {
    return []
  }

  const playerIds = ladder.map(({ brawlhallaId }) => brawlhallaId)
  const season = { from: last.startsAt, to: endsAt, playerIds }
  const sources = await Promise.all([readStoredPicks(database, season), readCollectedPicks(database, season)])

  return countedPlayers(...sources)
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
    picks: legendShares(season, legendId),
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

  const ladder = await readLadderPlayers(database, { startsAt: current.startsAt, ...floors })

  const [players, lastPlayers] = await Promise.all([
    readCurrentPlayers(database, current.startsAt, ladder),
    readLastPlayers(database, last, current.startsAt, ladder),
  ])

  const ladderPlayers = countByRegion(ladder)
  const changes = sampleChanges(players, lastPlayers)

  const samples: Samples = {
    season: { current: samplePicks(players), ladderPlayers },
    changes: changes.to.players >= pickPlayersFloor ? changes : null,
  }

  const winsByLegend = players.length >= pickPlayersFloor ? [...legendWins(players)] : []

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

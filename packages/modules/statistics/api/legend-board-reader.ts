import type { LegendPlayerContract } from '@brawltome/contracts'
import { createReadCache } from '@brawltome/foundation'
import type { createSeasonStartsReader, PlayerRuntime } from '@brawltome/player'
import { createPlayerStandingsReader } from '@brawltome/player'
import type { PlacedStanding } from '../domain/legend-boards'
import type { PlayerDetails } from './describe-players'
import { describePlayers } from './describe-players'
import type { SeasonLegendBoards } from './read-legend-boards'
import { readLegendBoards } from './read-legend-boards'

// season-picks stores new ratings this often
const boardsLifetimeMs = 5 * 60 * 1000

export type LegendBoardReader = {
  cachedBoards: () => Promise<SeasonLegendBoards>
  describeStandings: (standings: readonly PlacedStanding[]) => Promise<LegendPlayerContract[]>
  isKnownPlayer: (brawlhallaId: number) => Promise<boolean>
}

function mapStanding(standing: PlacedStanding, { player, tier }: PlayerDetails): LegendPlayerContract {
  const { place, look, rating, peakRating, wins, games } = standing

  return {
    place,
    player,
    region: look.region,
    rating,
    peakRating,
    wins,
    games,
    oneVsOne: { rating: look.rating, tier },
    seenAt: look.observedAt.toISOString(),
  }
}

// one for all procedures, so a board and its search count the same places
export function createLegendBoardReader(
  runtime: PlayerRuntime,
  cachedSeasonStarts: ReturnType<typeof createSeasonStartsReader>,
): LegendBoardReader {
  const { database, logger } = runtime
  const standingsReader = createPlayerStandingsReader(database, cachedSeasonStarts)

  const cachedBoards = createReadCache(async () => {
    try {
      return await readLegendBoards(database, cachedSeasonStarts)
    } catch (error) {
      // the cache answers with the last good ones, so nobody would notice otherwise
      logger.error('statistics.legend_boards.read_failed', error)

      throw error
    }
  }, boardsLifetimeMs)

  async function describeStandings(standings: readonly PlacedStanding[]): Promise<LegendPlayerContract[]> {
    const looks = standings.map(({ look }) => look)
    const detailsById = await describePlayers(runtime, standingsReader, looks)

    return standings.flatMap((standing) => {
      const details = detailsById.get(standing.look.brawlhallaId)

      return details ? [mapStanding(standing, details)] : []
    })
  }

  async function isKnownPlayer(brawlhallaId: number): Promise<boolean> {
    const { players } = await standingsReader.standingsOf([brawlhallaId])

    return players.length > 0
  }

  return { cachedBoards, describeStandings, isKnownPlayer }
}
